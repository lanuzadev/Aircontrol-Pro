// ESP32 Arduino + ArduinoJson 7. Solo simulación; no lee sensores ni emite IR.
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <time.h>
#include "config.h"
#include "root_ca.h"





// Cuenta exclusiva del simulador, con claims ownerUid y deviceId.



// Clave del nodo devices (p. ej. -O...), NO el campo hardwareId.


Preferences prefs;
String idToken, refreshToken, savedDay;
double totalKwh = 0, dayKwh = 0, dayOnSeconds = 0;
uint32_t tokenStarted = 0, tokenLifetime = 0, lastSample = 0, lastCheckpoint = 0;
const uint32_t SAMPLE_MS = 10000;

String encode(const String& input) {
  String output;
  const char* hex = "0123456789ABCDEF";
  for (size_t i = 0; i < input.length(); i++) {
    unsigned char c = input[i];
    if (isalnum(c) || c == '-' || c == '_' || c == '.' || c == '~') output += char(c);
    else { output += '%'; output += hex[c >> 4]; output += hex[c & 15]; }
  }
  return output;
}

int request(const String& url, const char* method, const String& body,
            const char* contentType, String& response) {
  WiFiClientSecure tls;
  tls.setCACert(FIREBASE_ROOT_CA);
  tls.setHandshakeTimeout(30);
  HTTPClient http;
  http.setConnectTimeout(20000);
  http.setTimeout(30000);
  String host = url.substring(8, url.indexOf('/', 8));
  IPAddress address;
  if (WiFi.status() != WL_CONNECTED) { Serial.println("RED: WiFi desconectado."); return -1; }
  if (!WiFi.hostByName(host.c_str(), address)) { Serial.printf("DNS: no se puede resolver %s\n", host.c_str()); return -1; }
  Serial.printf("HTTPS: %s | IP %s | RSSI %d | heap %u | bloque libre mayor %u\n", host.c_str(), address.toString().c_str(), WiFi.RSSI(), ESP.getFreeHeap(), ESP.getMaxAllocHeap());
  time_t utc = time(nullptr);
  Serial.printf("Hora UTC: %s", ctime(&utc));
  if (!http.begin(tls, url)) { Serial.println("No se pudo iniciar HTTPClient."); return -1; }
  http.addHeader("Content-Type", contentType);
  int status = http.sendRequest(method, body);
  if (status < 0) {
    char error[192] = {0};
    int tlsStatus = tls.lastError(error, sizeof(error));
    Serial.printf("HTTP: %s | TLS %d: %s\n", HTTPClient::errorToString(status).c_str(), tlsStatus, error);
  } else response = http.getString();
  http.end();
  // No imprimir URL, tokens ni respuesta de autenticación.
  return status;
}

bool authenticate() {
  String body, response;
  bool refreshing = refreshToken.length() > 0;
  String url;
  const char* contentType;
  if (refreshing) {
    url = String("https://securetoken.googleapis.com/v1/token?key=") + API_KEY;
    body = "grant_type=refresh_token&refresh_token=" + encode(refreshToken);
    contentType = "application/x-www-form-urlencoded";
  } else {
    JsonDocument payload;
    url = String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + API_KEY;
    payload["email"] = DEVICE_EMAIL;
    payload["password"] = DEVICE_PASSWORD;
    payload["returnSecureToken"] = true;
    serializeJson(payload, body);
    contentType = "application/json";
  }
  int status = request(url, "POST", body, contentType, response);
  body = "";
  JsonDocument result;
  if (status != 200 || deserializeJson(result, response)) {
    if (status < 0) Serial.printf("Autenticación no llegó al servidor: HTTP %d. Revisa el diagnóstico DNS/TLS anterior.\n", status);
    else Serial.printf("Autenticación rechazada: HTTP %d. Revisa la cuenta y contraseña.\n", status);
    idToken = "";
    if (status == 400 || status == 401) refreshToken = "";
    return false;
  }
  idToken = result[refreshing ? "id_token" : "idToken"].as<String>();
  refreshToken = result[refreshing ? "refresh_token" : "refreshToken"].as<String>();
  uint32_t seconds = result[refreshing ? "expires_in" : "expiresIn"].as<String>().toInt();
  tokenLifetime = (seconds > 120 ? seconds - 120 : 60) * 1000UL;
  tokenStarted = millis();
  return idToken.length() > 0;
}

bool put(const String& path, JsonDocument& payload) {
  String body, response;
  serializeJson(payload, body);
  String url = String(DATABASE_URL) + path + ".json?auth=" + encode(idToken);
  int status = request(url, "PUT", body, "application/json", response);
  if (status == 200) return true;
  Serial.printf("Escritura falló: HTTP %d\n", status);
  if (status == 401 || status == 403) {
    Serial.println("Revisa los claims ownerUid/deviceId y los IDs configurados.");
    idToken = "";
  }
  return false;
}

void setup() {
  Serial.begin(115200);
  prefs.begin("esp-sim", false);
  // Evita reutilizar acumulados si cambias el aire o propietario.
  String identity = String(OWNER_UID) + "/" + DEVICE_ID;
  if (prefs.getString("identity", "") != identity) {
    prefs.clear(); prefs.putString("identity", identity);
  }
  totalKwh = prefs.getDouble("total", 0);
  dayKwh = prefs.getDouble("daily", 0);
  dayOnSeconds = prefs.getDouble("onSeconds", 0);
  savedDay = prefs.getString("day", "");
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.println("Simulador ESPower: esperando WiFi y hora NTP...");
  // Nicaragua UTC-6, sin horario de verano.
  configTime(-6 * 3600, 0, "pool.ntp.org", "time.google.com");
  lastSample = millis();
}

void loop() {
  if ((uint32_t)(millis() - lastSample) < SAMPLE_MS) { delay(20); return; }
  uint32_t nowMs = millis();
  double hours = (uint32_t)(nowMs - lastSample) / 3600000.0;
  lastSample = nowMs;
  struct tm local;
  if (!getLocalTime(&local, 1000)) { Serial.println("Esperando hora NTP..."); return; }
  char date[11]; strftime(date, sizeof(date), "%Y-%m-%d", &local);
  if (savedDay != date) { savedDay = date; dayKwh = 0; dayOnSeconds = 0; }

  // 0.9–1.2 kW; corriente coherente con tensión y potencia simuladas.
  double voltage = 220.0 + random(-20, 21) / 10.0;
  double watts = 900.0 + random(0, 301);
  double current = watts / voltage;
  double increment = watts / 1000.0 * hours;
  totalKwh += increment; dayKwh += increment;
  dayOnSeconds = min(86400.0, dayOnSeconds + hours * 3600.0);
  if ((uint32_t)(nowMs - lastCheckpoint) >= 60000) {
    prefs.putDouble("total", totalKwh); prefs.putDouble("daily", dayKwh);
    prefs.putDouble("onSeconds", dayOnSeconds);
    prefs.putString("day", savedDay); lastCheckpoint = nowMs;
  }
  if (WiFi.status() != WL_CONNECTED) { Serial.println("Sin WiFi; acumulando localmente."); return; }
  if (idToken.isEmpty() || (uint32_t)(millis() - tokenStarted) >= tokenLifetime) {
    if (!authenticate()) return;
  }
  String base = String("/users/") + OWNER_UID;
  JsonDocument telemetry;
  telemetry["powerW"] = watts;
  telemetry["voltageV"] = voltage;
  telemetry["currentA"] = current;
  telemetry["energyKwh"] = totalKwh;
  telemetry["receivedAt"][".sv"] = "timestamp";
  telemetry["climate"]["power"] = true;
  telemetry["climate"]["temperature"] = 24;
  telemetry["climate"]["mode"] = "cool";
  telemetry["climate"]["fan"] = "auto";
  telemetry["climate"]["swing"] = false;
  if (!put(base + "/telemetry/" + DEVICE_ID, telemetry)) return;
  JsonDocument daily;
  daily["deviceId"] = DEVICE_ID;
  daily["date"] = date;
  daily["energyKwh"] = dayKwh;
  daily["onSeconds"] = dayOnSeconds;
  bool dailyOk = put(base + "/daily/" + DEVICE_ID + "_" + date, daily);
  Serial.printf("SIMULADO: %.0f W | %.1f V | %.2f A | hoy %.5f kWh | diario %s\n",
                watts, voltage, current, dayKwh, dailyOk ? "OK" : "ERROR");
}
