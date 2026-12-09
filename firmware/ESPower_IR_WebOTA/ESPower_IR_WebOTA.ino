// ESPower IR Web OTA - ESP8266 Core 3.1.2 / ArduinoJson 7.
// Nunca introducir la contraseña del propietario de Firebase en este sketch.
#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecureBearSSL.h>
#include <ESP8266WebServer.h>
#include "ESPowerWebOTA.h"
#include <umm_malloc/umm_heap_select.h>
#ifndef MMU_IRAM_HEAP
#error "Selecciona MMU: 16KB cache + 48KB IRAM and 2nd Heap (shared)"
#endif
#include "portal_page.h"
#include <LittleFS.h>
#include <ArduinoJson.h>
#include <IRremoteESP8266.h>
#include <IRsend.h>
#include <IRrecv.h>
#include <IRutils.h>
#include <Hash.h>
#include <time.h>
#include <sys/time.h>
#include <memory>
extern "C" {
#include <user_interface.h>
}
#include "config.h"
#include "root_ca.h"
#include "raw_capture.h"
#include <StackThunk.h>



const uint8_t IR_LED_PIN = 5;          // D1 NodeMCU / Wemos
const uint8_t IR_RECEIVER_PIN = 2;    // D4; receptor demodulado 38 kHz
const uint8_t PORTAL_BUTTON_PIN = 16;  // D0 -> pulsador -> GND (opcional)
const uint16_t CAPTURE_SIZE = 1024;
const uint16_t MAX_RAW_TIMINGS = 1024;
const uint32_t COMMAND_POLL_MS = 500, PRESENCE_MS = 20000, SCHEDULE_SYNC_MS = 120000;
const uint16_t HTTPS_TIMEOUT_MS = 20000;
const uint16_t HTTPS_FAST_TIMEOUT_MS = 8000; // Sondeos y descargas: fallar rapido para no congelar el bucle.
IRsend irsend(IR_LED_PIN);
std::unique_ptr<IRrecv> irrecv;
decode_results capture;
BearSSL::X509List trustAnchors(FIREBASE_ROOT_CA);
BearSSL::Session databaseSession, identitySession, tokenSession;

struct Climate {
  bool power = false, swing = false;
  int temperature = 24;
  String mode = "cool", fan = "auto";
};
struct Command {
  String id, kind, mappingId, label, icon;
  uint64_t expiresAt = 0, createdAt = 0;
  Climate climate;
  bool hasClimate = false;
};
String email, password, refreshToken, uid, ownerUid, deviceId, pairingCode;
String idToken;
uint32_t tokenDeadline = 0, pairingAttemptAt = 0;
Climate lastClimate;
bool climateKnown = false, fsReady = false, learning = false;
Command learnCommand, nextCommand;
bool capturePending=false, ackPending=false, commandReady=false, ackIsLearn=false;
String ackId, ackStatus, ackError;
uint32_t workAt=0, workPause=500;
uint8_t workFailures=0;
const char CAPTURE_JOB[]="/capture-job.json", CAPTURE_DATA[]="/capture-data.json", ACK_JOB[]="/pending-ack.json";
uint32_t authAt = 0, pairPollAt = 0, presenceAt = 0, commandsAt = 0, scheduleAt = 0, scanAt = 0;
bool authAttempted = false, schedulesRequested = false;
size_t prefetchPosition = 0;
bool prefetchActive = false;
bool assignmentChecked = false;
uint8_t httpsFailures = 0;   // Fallos de red consecutivos (no auth): senal de red en mal estado.
uint8_t prefetchFetched = 0; // Descargas de señal hechas en el pase de precarga actual.

void stopReceiver() {
  if (irrecv) { irrecv->disableIRIn(); irrecv.reset(); }
}
ESP8266WebServer portalServer(80);
ESPowerWebOTA webOta(portalServer);
String portalNonce, diagnostic, pendingSsid, pendingPassword, wifiTargetSsid;
uint32_t wifiChangeAt = 0;
bool apActive=false, wifiPending=false;
bool apManual=false, wifiOfflineTracking=false;
uint32_t wifiApplyAt=0, apOpenedAt=0, apCloseAt=0, apAttemptAt=0, wifiOfflineSince=0, restartAt=0;
void heapStats(uint32_t &dram, uint32_t &dramBlock, uint32_t &iram, uint32_t &iramBlock) {
  { HeapSelectDram selected; dram=ESP.getFreeHeap(); dramBlock=ESP.getMaxFreeBlockSize(); }
  { HeapSelectIram selected; iram=ESP.getFreeHeap(); iramBlock=ESP.getMaxFreeBlockSize(); }
}
bool tlsMemoryAvailable() {
  uint32_t dram, block, iram, iramBlock;
  heapStats(dram,block,iram,iramBlock);
  // Umbrales ajustados a buffer TLS RX de 4096 (antes 16384): ahorra ~12 KB por conexión.
  if (dram >= 16000 && block >= 5000 && iram >= 12000 && iramBlock >= 10000) return true;
  diagnostic=F("HTTPS aplazado: memoria insuficiente. Revisa MMU compartida y reinicia el circuito.");
  static uint32_t reportedAt=0;
  if (!reportedAt || uint32_t(millis()-reportedAt)>=10000) {
    reportedAt=millis();
    Serial.printf("RAM TLS: DRAM %u/bloque %u | IRAM %u/bloque %u\n",dram,block,iram,iramBlock);
  }
  return false;
}

bool due(uint32_t now, uint32_t before, uint32_t interval) {
  return uint32_t(now - before) >= interval;
}
bool clockReady() {
  return time(nullptr) > 1700000000;
}
uint64_t epochMs() {
  timeval now;
  gettimeofday(&now, nullptr);
  return uint64_t(now.tv_sec) * 1000ULL + now.tv_usec / 1000;
}
bool validId(const String &s) {
  if (!s.length() || s.length() > 128) return false;
  for (char c : s)
    if (!(isalnum(static_cast<unsigned char>(c)) || c == '_' || c == '-')) return false;
  return true;
}
bool validCode(const String &s) {
  if (s.length() != 6) return false;
  for (char c : s)
    if (c < '0' || c > '9') return false;
  return true;
}
String randomHex(size_t bytes) {
  String result;
  result.reserve(bytes * 2);
  for (size_t i = 0; i < bytes; i++) {
    uint8_t b;
    os_get_random(&b, 1);
    char out[3];
    snprintf(out, sizeof(out), "%02x", b);
    result += out;
  }
  return result;
}
String encodeUrl(const String &value) {
  String out;
  for (unsigned char c : value) {
    if (isalnum(c) || c == '-' || c == '_' || c == '.' || c == '~') out += char(c);
    else {
      char hex[4];
      snprintf(hex, sizeof(hex), "%%%02X", c);
      out += hex;
    }
  }
  return out;
}
void putClimate(JsonObject target, const Climate &c) {
  target["power"] = c.power;
  target["temperature"] = c.temperature;
  target["mode"] = c.mode;
  target["fan"] = c.fan;
  target["swing"] = c.swing;
}
Climate readClimate(JsonVariantConst value) {
  Climate c;
  c.power = value["power"] | false;
  c.swing = value["swing"] | false;
  c.temperature = value["temperature"] | 24;
  c.mode = value["mode"] | "cool";
  c.fan = value["fan"] | "auto";
  return c;
}
bool validClimate(const Climate &c) {
  return c.temperature >= 16 && c.temperature <= 30 && (c.mode == "cool" || c.mode == "dry" || c.mode == "fan" || c.mode == "auto") && (c.fan == "auto" || c.fan == "low" || c.fan == "medium" || c.fan == "high");
}
bool saveConfig() {
  JsonDocument doc;
  doc["email"] = email;
  doc["password"] = password;
  doc["refreshToken"] = refreshToken;
  doc["uid"] = uid;
  doc["ownerUid"] = ownerUid;
  doc["deviceId"] = deviceId;
  doc["code"] = pairingCode;
  doc["pairingAttemptAt"] = pairingAttemptAt;
  doc["climateKnown"] = climateKnown;
  putClimate(doc["climate"].to<JsonObject>(), lastClimate);
  File file = LittleFS.open("/config.tmp", "w");
  if (!file) return false;
  bool ok = serializeJson(doc, file) == measureJson(doc);
  file.flush();
  file.close();
  return ok && LittleFS.rename("/config.tmp", "/config.json");
}
void loadConfig() {
  File file = LittleFS.open("/config.json", "r");
  if (!file) return;
  JsonDocument doc;
  if (deserializeJson(doc, file)) {
    Serial.println(F("Configuracion ilegible; no se borrara automaticamente."));
    return;
  }
  email = doc["email"] | "";
  password = doc["password"] | "";
  refreshToken = doc["refreshToken"] | "";
  uid = doc["uid"] | "";
  ownerUid = doc["ownerUid"] | "";
  deviceId = doc["deviceId"] | "";
  invalidatePathCache();
  pairingCode = doc["code"] | "";
  pairingAttemptAt = doc["pairingAttemptAt"] | 0;
  climateKnown = doc["climateKnown"] | false;
  lastClimate = readClimate(doc["climate"]);
  if (!validClimate(lastClimate)) climateKnown = false;
}
void tlsSetup(BearSSL::WiFiClientSecure &client, const String &url) {
  client.setTrustAnchors(&trustAnchors);
  if (url.startsWith(DATABASE)) client.setSession(&databaseSession);
  else if (url.indexOf("securetoken.googleapis.com")>=0) client.setSession(&tokenSession);
  else client.setSession(&identitySession);
  // Buffer RX 4096: suficiente para endpoints REST de Firebase RTDB.
  // Las señales IR grandes se descargan con writeToStream() (streaming directo a LittleFS),
  // por lo que no necesitan el buffer completo de 16384. Ahorra ~12 KB por conexión.
  client.setBufferSizes(4096, 512);
  client.setTimeout(HTTPS_TIMEOUT_MS);
}
String requestName(const String &url) {
  // Solo etiquetas fijas: nunca registrar la URL que contiene el token.
  if (url.indexOf("identitytoolkit.googleapis.com")>=0) return F("Auth / identidad");
  if (url.indexOf("securetoken.googleapis.com")>=0) return F("Auth / renovar token");
  if (url.indexOf("/controllerAssignments/")>=0) return F("RTDB / consultar enlace");
  if (url.indexOf("/controllerPairings/")>=0) return F("RTDB / solicitar enlace");
  if (url.indexOf("/mappings/")>=0) return F("RTDB / mapeo IR");
  if (url.indexOf("/schedules")>=0) return F("RTDB / horarios");
  if (url.indexOf("/commands")>=0) return F("RTDB / ordenes");
  return F("RTDB / presencia");
}
void reportHttpResult(const String &url, int status, BearSSL::WiFiClientSecure &client, uint32_t startedAt) {
  if (status>=200 && status<300) { httpsFailures=0; return; }
  if (status<0 || status>=500) { if (httpsFailures<255) ++httpsFailures; }
  String name=requestName(url);
  diagnostic=name+": ";
  if (status==HTTPC_ERROR_READ_TIMEOUT) diagnostic+=F("tiempo de espera agotado al leer la respuesta");
  else if (status==-102) diagnostic+=F("respuesta JSON incompleta o no valida");
  else if (status<0) diagnostic+=HTTPClient::errorToString(status);
  else diagnostic+=String(F("HTTP "))+status;
  char tlsError[120];
  int tlsCode=client.getLastSSLError(tlsError,sizeof(tlsError));
  // BearSSL devuelve texto 'Unknown error code' para 0; 0 significa sin error registrado.
  if (tlsCode) diagnostic+=String(F(" | TLS "))+tlsCode+": "+tlsError;
  uint32_t dram,block,iram,iramBlock; heapStats(dram,block,iram,iramBlock);
  Serial.printf("%s | HTTP %d | TLS codigo %d | %u ms | DRAM %u/%u | IRAM %u/%u | RSSI %d\n",
    diagnostic.c_str(),status,tlsCode,uint32_t(millis()-startedAt),dram,block,iram,iramBlock,WiFi.RSSI());
}
int httpsJson(const String &url, const char *method, const String &body, JsonDocument *reply = nullptr,
              const char *contentType = "application/json", uint32_t timeoutMs = HTTPS_FAST_TIMEOUT_MS) {
  if (WiFi.status() != WL_CONNECTED || !clockReady()) return -100;
  if (!tlsMemoryAvailable()) return -103;
  Serial.printf("HTTPS %s | pila libre minima %u bytes\n",requestName(url).c_str(),ESP.getFreeContStack());
  BearSSL::WiFiClientSecure client;
  tlsSetup(client,url);
  client.setTimeout(timeoutMs);
  HTTPClient http;
  http.useHTTP10(true);
  http.setReuse(false);
  http.setTimeout(timeoutMs);
  if (!http.begin(client, url)) return -101;
  http.addHeader("Content-Type", contentType);
  uint32_t startedAt=millis();
  int status = http.sendRequest(method, body);
  if (status >= 200 && status < 300 && reply) {
    auto error = deserializeJson(*reply, http.getStream());
    if (error) {
      Serial.printf("JSON: %s | heap %u | bloque %u\n", error.c_str(), ESP.getFreeHeap(), ESP.getMaxFreeBlockSize());
      status = -102;
    }
  }
  reportHttpResult(url,status,client,startedAt);
  http.end();
  client.stop();
  return status;
}
// Rutas cacheadas: se reconstruyen solo cuando ownerUid o deviceId cambian,
// evitando concatenaciones de String en cada poll.
String _basePath, _devicePath, _queryDevice;
void invalidatePathCache() { _basePath=""; _devicePath=""; _queryDevice=""; }
String dbUrl(const String &path, const String &query = "") {
  return String(DATABASE) + "/" + path + ".json?auth=" + encodeUrl(idToken) + query;
}
String basePath() {
  if (!_basePath.length()) _basePath = "users/" + ownerUid;
  return _basePath;
}
String devicePath() {
  if (!_devicePath.length()) _devicePath = basePath() + "/devices/" + deviceId;
  return _devicePath;
}
String queryDevice() {
  if (!_queryDevice.length()) _queryDevice = "&orderBy=%22deviceId%22&equalTo=" + encodeUrl("\"" + deviceId + "\"");
  return _queryDevice;
}
String cacheName(const String &prefix, const String &key = "") {
  // LittleFS admite nombres de componente de hasta 31 caracteres. El sufijo
  // temporal ".tmp" también cuenta: m- + 20 hex + .json + .tmp = 31.
  String digest=sha1(ownerUid + "/" + deviceId + "/" + key);
  if (digest.length()>20) digest.remove(20);
  return "/" + prefix + "-" + digest + ".json";
}
String scheduleFile() {
  return cacheName("s");
}
String mappingFile(const String &key) {
  return cacheName("m", key);
}

bool authenticate() {
  if (idToken.length() && int32_t(tokenDeadline - millis()) > 0) return true;
  if (authAttempted && !due(millis(), authAt, 30000)) return false;
  authAttempted = true;
  authAt = millis();
  idToken = "";
  JsonDocument response;
  bool refreshed = false;
  if (refreshToken.length()) {
    int status = httpsJson(String("https://securetoken.googleapis.com/v1/token?key=") + API_KEY, "POST",
                           "grant_type=refresh_token&refresh_token=" + encodeUrl(refreshToken), &response, "application/x-www-form-urlencoded");
    if (status == 200) {
      String resultUid = response["user_id"] | "";
      if (!validId(resultUid) || (uid.length() && uid != resultUid)) return false;
      uid = resultUid;
      idToken = response["id_token"] | "";
      refreshToken = response["refresh_token"] | "";
      uint32_t seconds = String(response["expires_in"] | "3600").toInt();
      tokenDeadline = millis() + (seconds > 120 ? seconds - 60 : 60) * 1000UL;
      refreshed = true;
    } else if (status < 0 || status >= 500) return false;
  }
  if (!refreshed) {
    if (!email.length()) {
      // WiFi ya esta activo cuando se genera la identidad aleatoria del hardware.
      email = "ir-" + randomHex(16) + "@devices.espower.pro";
      password = randomHex(32);
      if (!saveConfig()) {
        Serial.println(F("No se pudo guardar identidad. No se creara una cuenta."));
        return false;
      }
    }
    JsonDocument request;
    request["email"] = email;
    request["password"] = password;
    request["returnSecureToken"] = true;
    String body;
    serializeJson(request, body);
    request.clear(); // El JSON de solicitud no debe coexistir con los buffers TLS.
    const char *endpoint = uid.length() ? "signInWithPassword" : "signUp";
    response.clear();
    int status = httpsJson(String("https://identitytoolkit.googleapis.com/v1/accounts:") + endpoint + "?key=" + API_KEY, "POST", body, &response);
    if (status == 400 && !uid.length()) {
      response.clear();  // Cuenta creada antes de un corte de corriente: recuperar la misma.
      status = httpsJson(String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + API_KEY, "POST", body, &response);
    }
    if (status != 200) return false;
    String resultUid = response["localId"] | "";
    if (!validId(resultUid) || (uid.length() && uid != resultUid)) return false;
    uid = resultUid;
    idToken = response["idToken"] | "";
    refreshToken = response["refreshToken"] | "";
    uint32_t seconds = String(response["expiresIn"] | "3600").toInt();
    tokenDeadline = millis() + (seconds > 120 ? seconds - 60 : 60) * 1000UL;
  }
  if (!idToken.length() || !refreshToken.length() || !saveConfig()) {
    idToken = "";
    return false;
  }
  Serial.println(String(F("Identidad de este ESP8266 (verificar en la app): ")) + uid);
  return true;
}
void configureWifi(bool manual) {
  if (apActive) { apManual=apManual || manual; apOpenedAt=millis(); apCloseAt=0; return; }
  if (apAttemptAt && !due(millis(),apAttemptAt,5000)) return;
  apAttemptAt=millis();
  WiFi.mode(WIFI_AP_STA);
  String name="ESPower-IR-"+String(ESP.getChipId(),HEX);
  apActive=WiFi.softAP(name.c_str()); // Red abierta; sin contraseña.
  apManual=manual;
  apOpenedAt=millis(); apCloseAt=0;
  if (apActive) {
    String apIp=WiFi.softAPIP().toString();
    Serial.printf("Portal AP %s | IP %s\n",name.c_str(),apIp.c_str());
  } else Serial.println(F("No se pudo iniciar el AP de configuración; se reintentará."));
}
void portalReply(int status, const String &message) {
  JsonDocument doc; doc["message"]=message;
  String body; serializeJson(doc,body);
  portalServer.sendHeader("Cache-Control","no-store");
  portalServer.sendHeader("Connection","close");
  portalServer.send(status,"application/json",body);
  portalServer.client().stop();
}
bool portalAuthorized() {
  if (!apActive || portalServer.arg("nonce")!=portalNonce) {
    portalReply(403,F("Abre el modo de configuración del circuito para modificarlo.")); return false;
  }
  return true;
}
bool wifiSettingsAuthorized() {
  if (portalServer.arg("nonce")!=portalNonce) {
    portalReply(403,F("Recarga el portal e inténtalo otra vez.")); return false;
  }
  return true;
}

void startPortalServer() {
  portalNonce=randomHex(16);
  portalServer.on("/api/status",HTTP_GET,[](){
    uint32_t dram,block,iram,iramBlock; heapStats(dram,block,iram,iramBlock);
    JsonDocument doc;
    doc["nonce"]=portalNonce; doc["fs"]=fsReady; doc["ap"]=apActive;
    doc["connected"]=WiFi.status()==WL_CONNECTED; doc["linked"]=ownerUid.length()>0 && assignmentChecked;
    doc["uid"]=uid; doc["ssid"]=WiFi.SSID(); doc["ip"]=WiFi.localIP().toString();
    doc["wifiTarget"]=wifiTargetSsid;
    bool targetReached=WiFi.status()==WL_CONNECTED && WiFi.SSID()==wifiTargetSsid;
    doc["wifiConnecting"]=wifiChangeAt && !targetReached && uint32_t(millis()-wifiChangeAt)<20000;
    doc["wifiFailed"]=wifiChangeAt && !targetReached && uint32_t(millis()-wifiChangeAt)>=20000;
    doc["clock"]=clockReady(); doc["dram"]=dram; doc["dramBlock"]=block;
    doc["iram"]=iram; doc["iramBlock"]=iramBlock; doc["diagnostic"]=diagnostic;
    String body; serializeJson(doc,body);
    portalServer.sendHeader("Cache-Control","no-store"); portalServer.sendHeader("Connection","close");
    portalServer.send(200,"application/json",body); portalServer.client().stop();
  });
  portalServer.on("/api/save",HTTP_POST,[](){
    if (!wifiSettingsAuthorized()) return;
    if (!fsReady) { portalReply(409,F("Primero inicializa el almacenamiento.")); return; }
    String code=portalServer.arg("code"), ssid=portalServer.arg("ssid"), pass=portalServer.arg("password");
    bool keep=portalServer.arg("keep")=="1";
    if ((code.length()&&!validCode(code)) || (!keep&&(!ssid.length()||ssid.length()>32||pass.length()>64)) || (keep&&!WiFi.SSID().length())) {
      portalReply(400,F("Revisa la red WiFi y el código de seis dígitos.")); return;
    }
    String previous=pairingCode; uint32_t previousAt=pairingAttemptAt;
    if (code.length()) { pairingCode=code; pairingAttemptAt=0; }
    if (!saveConfig()) { pairingCode=previous; pairingAttemptAt=previousAt; portalReply(500,F("No se pudo guardar la configuración.")); return; }
    if (!keep) {
      pendingSsid=ssid; pendingPassword=pass; wifiTargetSsid=ssid;
      wifiPending=true; wifiApplyAt=millis(); wifiChangeAt=millis();
      apManual=true; // Mantener el portal disponible mientras se prueba una red nueva.
    }
    apCloseAt=0; apOpenedAt=millis();
    portalReply(200,keep ? F("Configuración guardada.") : F("Conectando a la nueva red WiFi…"));
  });
  portalServer.on("/api/storage/init",HTTP_POST,[](){
    if (!portalAuthorized()) return;
    if (fsReady || portalServer.arg("confirm")!="BORRAR") { portalReply(409,F("Inicialización no autorizada; conserva los archivos existentes.")); return; }
    if (!LittleFS.format()) { portalReply(500,F("No se pudo preparar LittleFS. Revisa Flash Size con FS.")); return; }
    portalReply(200,F("Almacenamiento preparado. El circuito se reiniciará.")); restartAt=millis();
  });
  webOta.begin();
  portalServer.onNotFound([](){
    portalServer.sendHeader("Cache-Control","no-store"); portalServer.sendHeader("Connection","close");
    portalServer.send_P(200,"text/html; charset=utf-8",PORTAL_PAGE); portalServer.client().stop();
  });
  portalServer.begin();
}
void servicePortal() {
  portalServer.handleClient();
  webOta.service();
  if (restartAt && uint32_t(millis()-restartAt)>1000) ESP.restart();
  if (wifiPending && uint32_t(millis()-wifiApplyAt)>500) {
    wifiPending=false;
    WiFi.persistent(true); WiFi.begin(pendingSsid.c_str(),pendingPassword.c_str()); WiFi.persistent(false);
    pendingPassword=""; pendingSsid="";
  }
  bool wifiConnected=WiFi.status()==WL_CONNECTED;
  if (wifiConnected) {
    wifiOfflineTracking=false;
    if (!wifiPending && wifiChangeAt && WiFi.SSID()==wifiTargetSsid) {
      wifiChangeAt=0; wifiTargetSsid="";
    }
  }
  else if (!wifiOfflineTracking) { wifiOfflineSince=millis(); wifiOfflineTracking=true; }
  if (apActive && wifiConnected && assignmentChecked && ownerUid.length() && !pairingCode.length()) {
    if (!apCloseAt) apCloseAt=millis();
    // El AP de arranque se cierra pronto; el abierto con el botón dura cinco minutos.
    if ((apManual && uint32_t(millis()-apOpenedAt)>300000) || (!apManual && uint32_t(millis()-apCloseAt)>20000)) {
      WiFi.softAPdisconnect(true); WiFi.mode(WIFI_STA); apActive=false;
    }
  }
  if (!apActive && wifiOfflineTracking && uint32_t(millis()-wifiOfflineSince)>15000) configureWifi(false);
}
bool checkAssignment() {
  JsonDocument doc;
  int status = httpsJson(dbUrl("controllerAssignments/" + uid), "GET", "", &doc);
  if (status != 200) return false;
  assignmentChecked = true;
  String nextOwner = doc["ownerUid"] | "", nextDevice = doc["deviceId"] | "";
  if (doc.isNull()) {
    if (ownerUid.length()) {
      clearPendingWork();
      clearMappingCache();
      ownerUid = "";
      deviceId = "";
      invalidatePathCache();
      climateKnown = false;
      prefetchActive = false;
      learning = false;
      stopReceiver();
      saveConfig();
      Serial.println(F("Controlador desvinculado. Genera otro codigo en la app."));
    }
    return true;
  }
  if (!validId(nextOwner) || !validId(nextDevice)) return false;
  if (ownerUid != nextOwner || deviceId != nextDevice || pairingCode.length()) {
    bool changed = ownerUid != nextOwner || deviceId != nextDevice;
    ownerUid = nextOwner;
    deviceId = nextDevice;
    invalidatePathCache(); // ownerUid/deviceId cambiaron: invalidar rutas cacheadas.
    pairingCode = "";
    pairingAttemptAt = 0;
    if (changed) {
      clearPendingWork();
      clearMappingCache();
      climateKnown = false;
      learning = false;
      stopReceiver();
      schedulesRequested = false;
      prefetchActive = false;
    }
    if (!saveConfig()) {
      ownerUid = "";
      deviceId = "";
      invalidatePathCache();
      return false;
    }
    Serial.println(String(F("Enlazado con aire: ")) + deviceId);
  }
  return true;
}
void pairingLoop() {
  if (!due(millis(), pairPollAt, ownerUid.length() ? 60000 : 5000)) return;
  bool checked=checkAssignment();
  // Pausa real aunque la peticion agote su espera; si la red falla estando enlazado, duplicar la pausa.
  pairPollAt = millis() + ((!checked && ownerUid.length()) ? 60000 : 0);
  if (!checked) return; // No gastar un intento de enlace mientras RTDB no responde.
  if (ownerUid.length() || !validCode(pairingCode)) return;
  if (!pairingAttemptAt) {
    pairingAttemptAt = time(nullptr);
    if (!saveConfig()) {
      pairingAttemptAt = 0;
      return;
    }
    JsonDocument doc;
    doc["boardId"] = "ESP8266-" + String(ESP.getChipId(), HEX);
    doc["createdAt"][".sv"] = "timestamp";
    String body;
    serializeJson(doc, body);
    int status = httpsJson(dbUrl("controllerPairings/" + pairingCode + "/requests/" + uid), "PUT", body);
    pairPollAt=millis();
    Serial.println(status == 200 ? F("Solicitud enviada. Verifica el UID y confirma el enlace en la app.") : F("Solicitud no confirmada. Comprueba el codigo; si no aparece en la app, genera otro y abre el portal."));
  } else if (uint32_t(time(nullptr)) - pairingAttemptAt > 600) {
    pairingCode = "";
    pairingAttemptAt = 0;
    saveConfig();
    Serial.println(F("Espera de enlace finalizada. Genera otro codigo y abre el portal."));
  }
}

// Se descargan documentos directamente a LittleFS, no a un String gigante.
bool downloadFile(const String &url, const String &path, size_t maximum, uint32_t timeoutMs = HTTPS_FAST_TIMEOUT_MS) {
  const bool mapping=url.indexOf("/mappings/")>=0;
  const String name=requestName(url);
  if (WiFi.status() != WL_CONNECTED || !idToken.length()) {
    if (mapping) {
      diagnostic=String(name)+F(": descarga omitida; falta WiFi o token.");
      Serial.printf("%s: descarga omitida (WiFi %s, token %s)\n",name.c_str(),WiFi.status()==WL_CONNECTED?"conectado":"desconectado",idToken.length()?"presente":"ausente");
    }
    return false;
  }
  if (!tlsMemoryAvailable()) {
    if (mapping) Serial.printf("%s: descarga aplazada por memoria TLS\n",name.c_str());
    return false;
  }
  BearSSL::WiFiClientSecure client;
  tlsSetup(client,url);
  client.setTimeout(timeoutMs);
  HTTPClient http;
  http.useHTTP10(true);
  http.setReuse(false);
  http.setTimeout(timeoutMs);
  if (!http.begin(client, url)) {
    if (mapping) {
      diagnostic=String(name)+F(": no se pudo iniciar HTTPClient.begin.");
      Serial.printf("%s: HTTPClient.begin fallo\n",name.c_str());
    }
    return false;
  }
  if (mapping) Serial.printf("HTTPS %s | pila libre minima %u bytes\n",name.c_str(),ESP.getFreeContStack());
  uint32_t startedAt=millis();
  int status = http.GET();
  if (mapping) Serial.printf("GET %s | HTTP %d | contenido %d bytes\n",name.c_str(),status,http.getSize());
  reportHttpResult(url,status,client,startedAt);
  bool ok = false;
  int responseSize=http.getSize();
  if (status == 200 && (responseSize < 0 || size_t(responseSize) <= maximum)) {
    String tempPath=path+".tmp";
    File file = LittleFS.open(tempPath, "w");
    if (file) {
      int bytes = http.writeToStream(&file);
      file.flush();
      size_t fileSize=file.size();
      file.close();
      ok = bytes >= 0 && size_t(bytes) <= maximum && (responseSize<0 || bytes==responseSize);
      if (mapping && !ok) {
        diagnostic=String(name)+F(": escritura incompleta en LittleFS.");
        Serial.printf("%s: escritura incompleta | recibidos %d | archivo %u | contenido %d | limite %u\n",name.c_str(),bytes,unsigned(fileSize),responseSize,unsigned(maximum));
      }
    } else if (mapping) {
      FSInfo info;
      bool haveInfo=LittleFS.info(info);
      diagnostic=String(name)+F(": no se pudo abrir el archivo temporal en LittleFS.");
      Serial.printf("%s: no se pudo abrir temporal | nombre %u chars | LittleFS %u/%u bytes usados\n",name.c_str(),unsigned(tempPath.substring(tempPath.lastIndexOf('/')+1).length()),haveInfo?unsigned(info.usedBytes):0,haveInfo?unsigned(info.totalBytes):0);
    }
  } else if (mapping && status==200) {
    diagnostic=String(name)+F(": respuesta excede el limite permitido.");
    Serial.printf("%s: respuesta excede limite | contenido %d | limite %u\n",name.c_str(),responseSize,unsigned(maximum));
  }
  http.end();
  client.stop();
  if (ok) {
    ok = LittleFS.rename(path + ".tmp", path);
    if (mapping && !ok) {
      FSInfo info;
      bool haveInfo=LittleFS.info(info);
      diagnostic=String(name)+F(": fallo al renombrar el temporal en LittleFS.");
      Serial.printf("%s: fallo al renombrar temporal | LittleFS %u/%u bytes usados\n",name.c_str(),haveInfo?unsigned(info.usedBytes):0,haveInfo?unsigned(info.totalBytes):0);
    }
  }
  if (!ok) LittleFS.remove(path + ".tmp");
  return ok;
}
bool fetchMapping(const String &key) {
  diagnostic="";
  if (!validId(key)) {
    diagnostic=F("RTDB / mapeo IR: identificador de señal inválido.");
    return false;
  }
  bool ok=downloadFile(dbUrl(devicePath() + "/mappings/" + key), mappingFile(key), 16000);
  if (!ok && !diagnostic.length()) diagnostic=F("RTDB / mapeo IR: no se pudo descargar o guardar el archivo.");
  return ok;
}
String stateKey(const Climate &c) {
  return String("state_") + (c.power ? "on_" : "off_") + c.temperature + "_" + c.mode + "_" + c.fan + "_" + (c.swing ? "swing" : "fixed");
}
// Recorrer el objeto RTDB entrada por entrada permite hasta 100 horarios sin cargarlos todos en RAM.
bool beginRecords(File &file) {
  int c;
  do { c = file.read(); } while (c >= 0 && isspace(c));
  return c == '{';
}
bool nextRecord(File &file, String &key, JsonDocument &doc) {
  int c;
  do { c = file.read(); } while (c >= 0 && (isspace(c) || c == ','));
  if (c != '"') return false;
  key = file.readStringUntil('"');
  if (!validId(key)) return false;
  do { c = file.read(); } while (c >= 0 && isspace(c));
  if (c != ':') return false;
  doc.clear();
  return !deserializeJson(doc, file);
}
String mappingIndexFile() {
  return cacheName("i");
}
void syncSchedules() {
  if (!downloadFile(dbUrl(basePath() + "/schedules", queryDevice()), scheduleFile(), 65536)) {
    if (httpsFailures >= 2) scheduleAt = millis() + 180000; // Red en fallo: proximo intento en ~5 min.
    return;
  }
  // Indice superficial de TODAS las señales (botones y estados): precarga la cache.
  if (downloadFile(dbUrl(devicePath() + "/mappings", "&shallow=true"), mappingIndexFile(), 4096)) {
    prefetchPosition = 0;
    prefetchFetched = 0;
    prefetchActive = true;
  }
}
void prefetchMapping() {
  if (!prefetchActive || learning) return;
  // Red en fallo o cupo del pase agotado: no competir con el sondeo de ordenes.
  if (httpsFailures >= 2 || prefetchFetched >= 6) { prefetchActive = false; return; }
  File file = LittleFS.open(mappingIndexFile(), "r");
  if (!file) {
    prefetchActive = false;
    return;
  }
  if (!prefetchPosition) {
    if (!beginRecords(file)) {
      prefetchActive = false;
      return;
    }
  } else file.seek(prefetchPosition);
  String key;
  JsonDocument doc;
  if (nextRecord(file, key, doc)) {
    prefetchPosition = file.position();
    if (!LittleFS.exists(mappingFile(key))) {
      ++prefetchFetched;
      fetchMapping(key);
      commandsAt = millis() - COMMAND_POLL_MS; // Entrelazar: no demorar el siguiente sondeo de ordenes.
    }
  } else prefetchActive = false;
  file.close();
  doc.clear();
}

// Diario persistente: un corte entre el registro y el IR NO repite un toggle.
// No es posible garantizar exactamente una ejecucion fisica sin respuesta del aire.
String journalStatus(const String &key) {
  File file = LittleFS.open("/journal.log", "r");
  String status;
  while (file && file.available()) {
    String line = file.readStringUntil('\n');
    int first = line.indexOf('|'), second = line.indexOf('|', first + 1);
    if (first >= 0 && second > first && line.substring(first + 1, second) == key) {
      status = line.substring(second + 1);
      status.trim();
    }
    yield();
  }
  return status;
}
bool journalWrite(const String &key, const String &status) {
  File file = LittleFS.open("/journal.log", "a");
  if (!file) return false;
  String line = String(uint32_t(time(nullptr))) + "|" + key + "|" + status + "\n";
  bool ok = file.print(line) == line.length();
  file.flush();
  file.close();
  return ok;
}
void compactJournal() {
  File input = LittleFS.open("/journal.log", "r");
  if (!input || input.size() < 16384) return;
  File output = LittleFS.open("/journal.tmp", "w");
  if (!output) return;
  bool ok = true;
  uint32_t now = time(nullptr);
  while (input.available()) {
    String line = input.readStringUntil('\n');
    int first = line.indexOf('|');
    if (first <= 0) continue;
    uint32_t stamp = line.substring(0, first).toInt();
    bool schedule = line.charAt(first + 1) == 's';
    if (stamp <= now && now - stamp < (schedule ? 172800UL : 180UL)) {
      line += '\n';
      if (output.print(line) != line.length()) {
        ok = false;
        break;
      }
    }
    yield();
  }
  input.close();
  output.flush();
  output.close();
  if (ok) LittleFS.rename("/journal.tmp", "/journal.log");
  else LittleFS.remove("/journal.tmp");
}
bool readMapping(const String &key, JsonDocument &doc) {
  File file = LittleFS.open(mappingFile(key), "r");
  if (!file) return false;
  doc.clear();
  bool ok = !deserializeJson(doc, file) && doc["code"].is<const char *>();
  file.close();
  return ok;
}
bool sendMapping(const String &key, String &error, bool onlineFetch, uint64_t deadline = 0) {
  // Cache local primero: descargar de Firebase solo si falta o esta ilegible.
  // La cache se actualiza al aprender (tras confirmar la subida) y se borra al cambiar de enlace.
  bool online = onlineFetch && WiFi.status() == WL_CONNECTED;
  bool cached = LittleFS.exists(mappingFile(key));
  if (!cached && online) {
    Serial.printf("WARN: señal '%s' no precargada; fetch en tiempo real añadirá latencia\n", key.c_str());
    if (!fetchMapping(key)) {
      error = diagnostic.length() ? diagnostic : String(F("No se pudo obtener la señal vigente de Firebase."));
      Serial.println(error);
      return false;
    }
    cached = LittleFS.exists(mappingFile(key));
  }
  JsonDocument doc;
  bool loaded = cached && readMapping(key, doc);
  if (!loaded && cached && online && fetchMapping(key)) loaded = readMapping(key, doc);
  if (!loaded) {
    error = cached ? F("Señal IR vacía o inválida.") : F("No existe una señal IR guardada para esta acción.");
    return false;
  }
  String protocol = doc["protocol"] | "RAW";
  protocol.toUpperCase();
  const char *code = doc["code"].as<const char *>();
  int bits = doc["bits"] | 0;
  int frequency = doc["frequencyKhz"] | 38;
  if (frequency < 20 || frequency > 60 || !*code) {
    error = F("Frecuencia o código IR inválido.");
    return false;
  }
  if (deadline && epochMs() >= deadline) {
    error = F("La orden venció mientras se obtenía la señal.");
    return false;
  }
  bool ok = false;
  if (protocol == "RAW") {
    std::unique_ptr<uint16_t[]> timings(new (std::nothrow) uint16_t[MAX_RAW_TIMINGS]);
    if (!timings) {
      error = F("Memoria insuficiente para enviar IR.");
      return false;
    }
    uint16_t count = 0;
    const char *p = code;
    while (*p) {
      while (*p && (isspace(static_cast<unsigned char>(*p)) || *p == ',')) p++;
      if (!*p) break;
      if (!isdigit(static_cast<unsigned char>(*p)) || count == MAX_RAW_TIMINGS) {
        error = F("RAW inválido o demasiado largo (máximo 1024 tiempos).");
        return false;
      }
      char *end;
      unsigned long duration = strtoul(p, &end, 10);
      if (duration > 65535 || (*end && *end != ',' && !isspace(static_cast<unsigned char>(*end)))) {
        error = F("RAW requiere tiempos de 0 a 65535 microsegundos.");
        return false;
      }
      timings[count++] = duration;
      p = end;
    }
    if (count < 8) {
      error = F("La señal RAW es demasiado corta.");
      return false;
    }
    irsend.sendRaw(timings.get(), count, frequency);
    ok = true;
  } else {
    decode_type_t type = strToDecodeType(protocol.c_str());
    if (type == UNKNOWN || bits < 1 || bits > 1024) {
      error = F("Protocolo no reconocido o número de bits inválido.");
      return false;
    }
    if (hasACState(type)) {
      if (bits % 8 || bits > 1024) {
        error = F("El estado HEX requiere bytes completos.");
        return false;
      }
      uint8_t state[128];
      size_t count = 0;
      const char *p = code;
      if (p[0] == '0' && (p[1] == 'x' || p[1] == 'X')) p += 2;
      while (*p && count < sizeof(state)) {
        while (*p && (isspace(static_cast<unsigned char>(*p)) || *p == ',')) p++;
        if (!*p) break;
        if (!isxdigit(static_cast<unsigned char>(p[0])) || !isxdigit(static_cast<unsigned char>(p[1]))) {
          error = F("Estado HEX inválido.");
          return false;
        }
        char pair[3] = { p[0], p[1], 0 };
        state[count++] = strtoul(pair, nullptr, 16);
        p += 2;
      }
      if (*p || count != size_t(bits / 8)) {
        error = F("La longitud HEX no coincide con los bits.");
        return false;
      }
      ok = irsend.send(type, state, count);
    } else {
      if (bits > 64) {
        error = F("Este protocolo necesita un valor de hasta 64 bits.");
        return false;
      }
      char *end;
      uint64_t value = strtoull(code, &end, 16);
      while (*end && isspace(static_cast<unsigned char>(*end))) end++;
      if (end == code || *end || (bits < 64 && (value >> bits))) {
        error = F("Valor HEX inválido para el número de bits.");
        return false;
      }
      ok = irsend.send(type, value, bits, IRsend::minRepeats(type));
    }
  }
  if (!ok) error = F("La biblioteca no pudo emitir este protocolo.");
  return ok;
}
void rememberClimate(const Climate &c) {
  lastClimate = c;
  climateKnown = true;
  if (!saveConfig()) Serial.println(F("No se pudo persistir el ultimo estado IR."));
}
void presence() {
  JsonDocument doc;
  doc["receivedAt"][".sv"] = "timestamp";
  if (climateKnown) putClimate(doc["climate"].to<JsonObject>(), lastClimate);
  String body;
  serializeJson(doc, body);
  int status = httpsJson(dbUrl(basePath() + "/controllers/" + deviceId), "PUT", body);
  if (status == 401 || status == 403) assignmentChecked=false;
  if (status < 0 || status >= 500) presenceAt = millis() + 40000; // Red en fallo: proxima presencia en ~60 s.
}
bool saveJob(const char *path, JsonDocument &doc) {
  if (doc.overflowed() || measureJson(doc)>2048) return false;
  String temp=String(path)+".tmp";
  File file=LittleFS.open(temp,"w");
  if (!file) return false;
  bool ok=serializeJson(doc,file)==measureJson(doc);
  file.flush(); file.close();
  if (ok) ok=LittleFS.rename(temp,path);
  if (!ok) LittleFS.remove(temp);
  return ok;
}
void clearPendingWork() {
  capturePending=false; ackPending=false; commandReady=false;
  ackId=""; ackStatus=""; ackError="";
  LittleFS.remove(CAPTURE_JOB); LittleFS.remove(CAPTURE_DATA); LittleFS.remove(ACK_JOB);
}
// Borra las señales en cache: tras un desvinculado o cambio de aire podrian no ser vigentes.
void clearMappingCache() {
  Dir dir = LittleFS.openDir("/");
  while (dir.next()) {
    String name = dir.fileName();
    int slash = name.lastIndexOf('/');
    String base = slash >= 0 ? name.substring(slash + 1) : name;
    if (base.startsWith("m-") || base.startsWith("i-"))
      LittleFS.remove(name.startsWith("/") ? name : "/" + name);
    yield();
  }
}
bool scopedJob(JsonDocument &doc) {
  return ownerUid.length() && String(doc["ownerUid"]|"")==ownerUid && String(doc["deviceId"]|"")==deviceId;
}
bool acknowledge(const Command &command, const char *status, const String &error = "") {
  // Persist first. The PATCH runs from loop(), never inside capture/IR processing.
  if (ackPending && ackId!=command.id) return false;
  ackId=command.id; ackStatus=status; ackError=error.substring(0,290);
  ackIsLearn=command.kind=="learn"; ackPending=true;
  workAt=millis(); workPause=500; workFailures=0;
  JsonDocument doc;
  doc["ownerUid"]=ownerUid; doc["deviceId"]=deviceId; doc["id"]=ackId;
  doc["status"]=ackStatus; doc["error"]=ackError; doc["learn"]=ackIsLearn;
  bool saved=saveJob(ACK_JOB,doc);
  if (!saved) Serial.println(F("No se pudo persistir la confirmacion; se conserva en RAM."));
  return saved;
}
void finishLearn(const char *status, const String &error = "") {
  learning=false; stopReceiver();
  diagnostic=error.length() ? String(F("Aprendizaje IR: "))+error : String(F("Captura subida. Confirmacion pendiente."));
  Serial.println(diagnostic);
  journalWrite("c:"+learnCommand.id,status);
  acknowledge(learnCommand,status,error);
}
void loadPendingWork() {
  JsonDocument doc;
  { File file=LittleFS.open(ACK_JOB,"r");
    if (file && file.size()<=2048 && !deserializeJson(doc,file) && scopedJob(doc) && validId(doc["id"]|"")) {
      ackId=doc["id"].as<String>(); ackStatus=doc["status"]|"failed"; ackError=doc["error"]|""; ackIsLearn=doc["learn"]|false;
      ackPending=ackStatus=="acknowledged" || ackStatus=="failed" || ackStatus=="expired";
    }
  }
  if (ackPending) { diagnostic=F("Reanudando confirmacion pendiente."); return; }
  doc.clear();
  { File file=LittleFS.open(CAPTURE_JOB,"r");
    if (file && file.size()<=2048 && !deserializeJson(doc,file) && scopedJob(doc) && validId(doc["id"]|"") && validId(doc["mappingId"]|"") && LittleFS.exists(CAPTURE_DATA)) {
      learnCommand.id=doc["id"].as<String>(); learnCommand.mappingId=doc["mappingId"].as<String>(); learnCommand.kind="learn";
      learnCommand.expiresAt=doc["expiresAt"].as<uint64_t>(); capturePending=true;
      diagnostic=F("Reanudando subida de captura guardada."); return;
    }
  }
  clearPendingWork();
}
void retryWork(int status) {
  if (workFailures<6) ++workFailures;
  workPause=std::min(30000UL,1000UL<<workFailures); workAt=millis();
  if (status==401 || status==403) assignmentChecked=false;
  Serial.printf("Operacion pendiente; reintento en %u ms (HTTP %d).\n",workPause,status);
}
int uploadCaptureFile() {
  File file=LittleFS.open(CAPTURE_DATA,"r");
  if (!file || file.size()>16000 || file.size()<2) return -105;
  if (!tlsMemoryAvailable()) return -103;
  String url=dbUrl(devicePath()+"/mappings/"+learnCommand.mappingId,"&print=silent");
  BearSSL::WiFiClientSecure client; tlsSetup(client,url);
  HTTPClient http; http.useHTTP10(true); http.setReuse(false); http.setTimeout(HTTPS_TIMEOUT_MS);
  if (!http.begin(client,url)) return -101;
  http.addHeader("Content-Type","application/json");
  Serial.printf("Subiendo captura desde LittleFS | %u bytes | pila libre minima %u\n",unsigned(file.size()),ESP.getFreeContStack());
  uint32_t began=millis();
  int status=http.sendRequest("PUT",&file,file.size());
  reportHttpResult(url,status,client,began);
  Serial.printf("Subida IR HTTP %d | pila TLS usada %u bytes\n",status,stack_thunk_get_max_usage());
  http.end(); client.stop(); file.close();
  return status;
}
void servicePendingWork() {
  if (!due(millis(),workAt,workPause)) return;
  if (ackPending) {
    String body;
    { JsonDocument doc; doc["status"]=ackStatus; doc["acknowledgedAt"][".sv"]="timestamp";
      if (ackError.length()) doc["error"]=ackError; serializeJson(doc,body); }
    int status=httpsJson(dbUrl(basePath()+"/commands/"+ackId,"&print=silent"),"PATCH",body);
    if (status<200 || status>=300) { retryWork(status); return; }
    journalWrite("c:"+ackId,ackStatus);
    if (ackIsLearn) { diagnostic=ackError.length() ? String(F("Aprendizaje IR: "))+ackError : String(F("Captura IR guardada y confirmada en la app.")); Serial.println(diagnostic); }
    clearPendingWork();
    learnCommand=Command(); workAt=millis();
    commandsAt=millis()-COMMAND_POLL_MS; // Sondear de inmediato por si hay otra orden en cola.
    return;
  }
  if (capturePending) {
    int status=uploadCaptureFile(); // Returns and destroys TLS/file before queuing the ACK.
    if (status==-105) { capturePending=false; finishLearn("failed",F("Archivo de captura ausente o invalido.")); return; }
    if (status<200 || status>=300) { retryWork(status); return; }
    capturePending=false;
    // Subida confirmada: la cache local pasa a reflejar la señal recien aprendida.
    String cached=mappingFile(learnCommand.mappingId);
    LittleFS.remove(cached);
    if (!LittleFS.rename(CAPTURE_DATA,cached)) Serial.println(F("No se pudo actualizar la cache local de la señal."));
    finishLearn("acknowledged");
  }
}
void handleCommand(const Command &c) {
  if (learning || capturePending || ackPending) return;
  String previous = journalStatus("c:" + c.id);
  if (previous.length()) {
    const char *status = previous == "acknowledged" ? "acknowledged" : previous == "expired" ? "expired"
                                                                                             : "failed";
    acknowledge(c, status, previous == "started" ? "Se reinició el controlador durante la operación; no se repetirá IR." : "");
    return;
  }
  if (c.expiresAt <= epochMs()) {
    journalWrite("c:" + c.id, "expired");
    acknowledge(c, "expired", F("La orden venció antes de ejecutarse."));
    return;
  }
  if (!validId(c.mappingId) || (c.hasClimate && !validClimate(c.climate))) {
    acknowledge(c, "failed", F("Orden inválida."));
    return;
  }
  if (!journalWrite("c:" + c.id, "started")) {
    acknowledge(c, "failed", F("No se pudo registrar la orden en LittleFS."));
    return;
  }
  if (c.kind == "learn") {
    if (ESP.getFreeHeap() < 9000 || ESP.getMaxFreeBlockSize() < 4096) {
      journalWrite("c:" + c.id, "failed"); acknowledge(c, "failed", F("Memoria insuficiente para iniciar captura IR.")); return;
    }
    irrecv.reset(new (std::nothrow) IRrecv(IR_RECEIVER_PIN, CAPTURE_SIZE, 50, false));
    if (!irrecv) { journalWrite("c:" + c.id, "failed"); acknowledge(c, "failed", F("No se pudo crear el receptor IR.")); return; }
    irrecv->enableIRIn();
    learnCommand = c;
    learning = true;
    irrecv->resume();
    diagnostic=F("Aprendizaje IR activo en GPIO2 (D4). Esperando una señal completa.");
    Serial.println(F("Aprendizaje IR: apunta el control al receptor y pulsa el botón."));
    return;
  }
  if (c.kind != "button" && c.kind != "climate") {
    journalWrite("c:" + c.id, "failed");
    acknowledge(c, "failed", F("Tipo de orden no soportado."));
    return;
  }
  String error;
  bool sent = sendMapping(c.mappingId, error, true, c.expiresAt);
  if (sent && c.hasClimate) rememberClimate(c.climate);
  journalWrite("c:" + c.id, sent ? "acknowledged" : "failed");
  acknowledge(c, sent ? "acknowledged" : "failed", error);
  if (sent) {
    Serial.println(String(F("IR emitido: ")) + c.mappingId);
    presenceAt=millis()-PRESENCE_MS;
  }
}
void pollCommands() {
  JsonDocument doc;
  if (httpsJson(dbUrl(basePath()+"/commands",queryDevice()+"&limitToLast=8"),"GET","",&doc)!=200) return;
  JsonObject selected;
  String selectedId;
  uint64_t oldest=UINT64_MAX;
  for (JsonPair pair:doc.as<JsonObject>()) {
    JsonObject value=pair.value().as<JsonObject>();
    if (String(value["status"]|"")!="pending" || String(value["deviceId"]|"")!=deviceId) continue;
    uint64_t created=value["createdAt"].as<uint64_t>();
    if (created<oldest) { oldest=created; selected=value; selectedId=pair.key().c_str(); }
  }
  if (selected.isNull()) { doc.clear(); return; }
  nextCommand=Command();
  nextCommand.id=selectedId; nextCommand.kind=selected["kind"]|"";
  nextCommand.mappingId=selected["mappingId"]|""; nextCommand.label=selected["label"]|"Boton IR";
  nextCommand.icon=selected["icon"]|"radio"; nextCommand.expiresAt=selected["expiresAt"].as<uint64_t>();
  nextCommand.createdAt=oldest; nextCommand.hasClimate=selected["climate"].is<JsonObject>();
  if (nextCommand.hasClimate) nextCommand.climate=readClimate(selected["climate"]);
  doc.clear(); // Liberar memoria del doc antes de que se ejecute el comando en el siguiente ciclo.
  commandReady=true; // Process on the next loop, after doc and TLS have been freed.
}
struct RawFileWriter {
  File &file;
  char buffer[128];
  size_t used=0, count=0;
  bool flush() {
    if (!used) return true;
    bool ok=file.write(reinterpret_cast<const uint8_t *>(buffer),used)==used;
    Serial.write(reinterpret_cast<const uint8_t *>(buffer),used);
    used=0; yield(); return ok;
  }
  bool operator()(uint16_t value) {
    char text[8]; int length=snprintf(text,sizeof(text),count ? ",%u" : "%u",unsigned(value));
    if (length<0 || size_t(length)>=sizeof(text)) return false;
    if (used+size_t(length)>sizeof(buffer) && !flush()) return false;
    memcpy(buffer+used,text,length); used+=length; ++count; return true;
  }
};
void captureLoop() {
  if (!learning || !irrecv) return;
  if (learnCommand.expiresAt <= epochMs()) {
    finishLearn("expired", F("No llegó una captura antes del vencimiento."));
    return;
  }
  if (!irrecv->decode(&capture)) return;
  if (!capture.rawbuf || capture.rawlen<2 || capture.rawlen>CAPTURE_SIZE) {
    finishLearn("failed",F("Limites del buffer IR invalidos.")); return;
  }
  diagnostic=String(F("Captura IR recibida: "))+capture.rawlen+F(" tiempos.");
  Serial.printf("Captura IR: %u tiempos | overflow %s | protocolo %d\n",capture.rawlen,capture.overflow ? "si" : "no",int(capture.decode_type));
  if (capture.overflow) {
    irrecv->resume();
    finishLearn("failed", F("La señal excede el búfer de captura de 1024 tiempos. Pulsa una vez sin mantener la tecla."));
    return;
  }
  const size_t length=espower::rawLength(capture.rawbuf,capture.rawlen,kRawTick,MAX_RAW_TIMINGS);
  if (!length || length>MAX_RAW_TIMINGS) { finishLearn("failed",F("La señal RAW excede la capacidad o es invalida.")); return; }
  if (length<8) { irrecv->resume(); return; }
  irrecv->disableIRIn(); // Freeze buffers. Do not destroy until the streamed copy ends.
  Serial.printf("Protocolo: %s | bits: %u\n",typeToString(capture.decode_type).c_str(),capture.bits);
  if (hasACState(capture.decode_type)) {
    Serial.print(F("Estado HEX: "));
    for (size_t i=0;i<std::min(size_t((capture.bits+7)/8),sizeof(capture.state));++i) {
      Serial.printf("%02X",capture.state[i]); if ((i&15)==15) yield();
    }
    Serial.println();
  } else {
    Serial.print(capture.decode_type==UNKNOWN ? F("Huella HEX (UNKNOWN; reproducir con RAW): 0x") : F("Valor HEX: 0x"));
    Serial.println(uint64ToString(capture.value,16));
  }
  File file=LittleFS.open("/capture-data.tmp","w");
  if (!file) { finishLearn("failed",F("No se pudo guardar la captura local.")); return; }
  bool ok;
  { JsonDocument meta;
    meta["id"]=learnCommand.mappingId; meta["label"]=learnCommand.label.substring(0,100); meta["icon"]=learnCommand.icon;
    meta["protocol"]="RAW"; meta["bits"]=0; meta["frequencyKhz"]=38;
    String prefix; serializeJson(meta,prefix);
    ok=!meta.overflowed() && prefix.endsWith("}");
    if (ok) { prefix.remove(prefix.length()-1); ok=file.print(prefix)==prefix.length() && file.print(",\"code\":\"")==9; }
  }
  Serial.printf("RAW[%u] (microsegundos):\n",unsigned(length));
  { RawFileWriter writer{file};
    if (ok) ok=espower::emitRaw(capture.rawbuf,capture.rawlen,kRawTick,MAX_RAW_TIMINGS,writer) && writer.flush();
  }
  Serial.println();
  if (ok) ok=file.print("\"}")==2;
  file.flush(); file.close();
  stopReceiver(); capture=decode_results(); // No pointers into the freed receiver survive.
  if (ok) ok=LittleFS.rename("/capture-data.tmp",CAPTURE_DATA);
  if (ok) {
    JsonDocument job; job["ownerUid"]=ownerUid; job["deviceId"]=deviceId;
    job["id"]=learnCommand.id; job["mappingId"]=learnCommand.mappingId; job["expiresAt"]=learnCommand.expiresAt;
    ok=saveJob(CAPTURE_JOB,job);
  }
  if (!ok) { finishLearn("failed",F("No se pudo persistir la captura completa.")); return; }
  learning=false; capturePending=true; workAt=millis(); workPause=500; workFailures=0;
  diagnostic=F("Captura guardada localmente. Subida pendiente."); Serial.println(diagnostic);

}
void runSchedules() {
  if (!clockReady() || !ownerUid.length() || learning) return;
  File file = LittleFS.open(scheduleFile(), "r");
  if (!file || !beginRecords(file)) return;
  time_t now = time(nullptr);
  tm local;
  localtime_r(&now, &local);
  char timeText[6], dateText[11];
  strftime(timeText, sizeof(timeText), "%H:%M", &local);
  strftime(dateText, sizeof(dateText), "%Y-%m-%d", &local);
  String key;
  JsonDocument doc;
  while (nextRecord(file, key, doc)) {
    if (!(doc["enabled"] | false) || String(doc["deviceId"] | "") != deviceId || String(doc["time"] | "") != timeText) continue;
    bool day = false;
    for (JsonVariantConst d : doc["days"].as<JsonArrayConst>())
      if (d.as<int>() == local.tm_wday) day = true;
    if (!day) continue;
    Climate c = readClimate(doc["climate"]);
    if (!validClimate(c)) continue;
    String occurrence = "s:" + sha1(ownerUid + "/" + deviceId) + ":" + key + ":" + dateText + ":" + timeText;
    if (journalStatus(occurrence).length()) continue;
    if (!journalWrite(occurrence, "started")) continue;
    String error;
    bool sent = sendMapping(stateKey(c), error, false);
    journalWrite(occurrence, sent ? "acknowledged" : "failed");
    if (sent) {
      rememberClimate(c);
      presenceAt = millis() - PRESENCE_MS;
      Serial.println(String(F("Horario IR emitido: ")) + key);
    } else Serial.println(String(F("Horario sin emitir: ")) + error);
    yield();
  }
}
void statusReport() {
  Serial.println(String(F("UID ESP8266: ")) + uid);
  Serial.println(String(F("Owner UID: ")) + ownerUid);
  Serial.println(String(F("Device ID: ")) + deviceId);
  Serial.printf("Portal AP %s | IP %s\n",apActive ? "activo" : "inactivo",WiFi.softAPIP().toString().c_str());
  Serial.printf("WiFi %s | RSSI %d | heap %u | bloque %u | hora %s\n", WiFi.status() == WL_CONNECTED ? "conectado" : "sin conexion", WiFi.RSSI(), ESP.getFreeHeap(), ESP.getMaxFreeBlockSize(), clockReady() ? "sincronizada" : "pendiente");
}
void setup() {
  Serial.begin(115200); Serial.setTimeout(100);
  system_update_cpu_freq(160); // BearSSL is CPU-intensive; use its recommended frequency.
  pinMode(PORTAL_BUTTON_PIN,INPUT); // GPIO16: resistencia externa 10k a 3.3 V.
  // Reservar Strings grandes al inicio para evitar fragmentación del heap por reallocs sucesivos.
  idToken.reserve(1200);
  refreshToken.reserve(600);
  email.reserve(60);
  password.reserve(70);
  ownerUid.reserve(64);
  deviceId.reserve(64);
  uid.reserve(64);
  diagnostic.reserve(256);
  LittleFS.setConfig(LittleFSConfig(false)); fsReady=LittleFS.begin();
  if (fsReady) { loadConfig(); loadPendingWork(); }
  diagnostic=fsReady ? ESP.getResetReason() : String(F("LittleFS pendiente de inicializar desde este portal."));
  WiFi.persistent(false); WiFi.mode(WIFI_AP_STA); WiFi.setAutoReconnect(true);
  webOta.onUploadStart([](){ learning=false; stopReceiver(); });
  startPortalServer();
  configureWifi(false);
  WiFi.begin(); // Intenta la red guardada mientras el portal ya está disponible.
  configTime("CST6","time.google.com","pool.ntp.org","time.cloudflare.com");
  irsend.begin();
  Serial.println(F("ESPower IR 1.0.9 - las tareas de fondo ceden el paso a las ordenes con red inestable."));
}
void loop() {
  servicePortal();
  if (webOta.shouldPauseApplication() || restartAt) { yield(); return; }
  // yield() en vez de delay(5): alimenta el watchdog y cede al WiFi stack sin bloquear
  // 5 ms fijos. Usar delay(10) solo donde realmente se necesita esperar el reloj NTP.
  if (!fsReady) { yield(); return; }
  if (Serial.available()) {
    String input = Serial.readStringUntil('\n');
    input.trim();
    input.toUpperCase();
    if (input == "CONFIG") {
      learning = false;
      stopReceiver();
      configureWifi(true);
    } else if (input == "STATUS") statusReport();
  }
  static uint32_t heldAt = 0;
  static bool portalTriggered = false, buttonArmed=false;
  static uint32_t highAt=0;
  if (digitalRead(PORTAL_BUTTON_PIN)==HIGH) { if (!highAt) highAt=millis(); if (uint32_t(millis()-highAt)>1000) buttonArmed=true; } else highAt=0;
  if (digitalRead(PORTAL_BUTTON_PIN) == LOW) {
    if (!heldAt) heldAt = millis();
    if (buttonArmed && !portalTriggered && due(millis(), heldAt, 3000)) {
      portalTriggered = true;
      learning = false;
      stopReceiver();
      configureWifi(true);
    }
  } else {
    heldAt = 0;
    portalTriggered = false;
  }
  captureLoop();
  // Capturar primero: las peticiones HTTPS pueden bloquear el bucle varios segundos.
  // El receptor se libera antes de subir la captura; se retoma presencia al terminar.
  if (learning) { yield(); return; }
  if (!clockReady()) {
    delay(10); // Espera real: NTP aún no sincronizado, no tiene sentido girar rápido.
    return;
  }
  if (ownerUid.length() && assignmentChecked && due(millis(), scanAt, 1000)) {
    scanAt = millis();
    runSchedules();
  }
  if (WiFi.status()!=WL_CONNECTED) { yield(); return; }
  if (!idToken.length() || int32_t(tokenDeadline-millis())<=0) { authenticate(); yield(); return; }
  if (!assignmentChecked) {
    if (due(millis(),pairPollAt,5000)) { checkAssignment(); pairPollAt=millis(); }
    yield(); return;
  }
  if (ackPending || capturePending) { servicePendingWork(); yield(); return; }
  if (commandReady) {
    commandReady=false; handleCommand(nextCommand); nextCommand=Command(); yield(); return;
  }
  if (due(millis(),pairPollAt,ownerUid.length() ? 60000 : 5000)) { pairingLoop(); yield(); return; }
  if (!ownerUid.length()) { yield(); return; }
  if (due(millis(),commandsAt,COMMAND_POLL_MS)) {
    pollCommands();
    commandsAt=millis(); // Espaciar consultas desde el final de HTTPS para dejar tiempo a otras tareas.
    yield(); return;
  }
  if (due(millis(),presenceAt,PRESENCE_MS)) { presenceAt=millis(); presence(); yield(); return; }
  if (!schedulesRequested || due(millis(),scheduleAt,SCHEDULE_SYNC_MS)) {
    schedulesRequested=true; scheduleAt=millis(); syncSchedules(); compactJournal(); yield(); return;
  }
  prefetchMapping();

  yield();
}
