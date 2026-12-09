#include "ESPowerPortal.h"
#include <ArduinoJson.h>
#include "portal_page.h"
#if defined(ESP32)
  #include <esp_system.h>
#endif

namespace {
const size_t LOG_LIMIT = 3000;
const uint32_t CONNECT_TIMEOUT_MS = 15000;
const uint32_t RECOVERY_DELAY_MS = 30000;
ESPowerWebServer standaloneServer(80);

String deviceId() {
#if defined(ESP8266)
  return String(ESP.getChipId(), HEX);
#elif defined(ESP32)
  const uint64_t mac = ESP.getEfuseMac();
  char id[13];
  snprintf(id, sizeof(id), "%04x%08x", uint16_t(mac >> 32), uint32_t(mac));
  return String(id);
#endif
}

uint32_t hardwareRandom() {
#if defined(ESP8266)
  return ESP.random();
#elif defined(ESP32)
  return esp_random();
#endif
}
}

ESPowerPortal::ESPowerPortal() : server_(standaloneServer), ota_(server_) {
  log_.reserve(LOG_LIMIT + 128);
}

ESPowerPortal::ESPowerPortal(ESPowerWebServer &server) : server_(server), ota_(server_) {
  log_.reserve(LOG_LIMIT + 128);
}

void ESPowerPortal::begin() {
  Serial.println(String(F("Portal ESPower · arranque: ")) + ESP.getResetReason());
#if defined(ESP8266)
  WiFi.hostname(String("ESPower-") + deviceId());
#elif defined(ESP32)
  const String hostName = String("ESPower-") + deviceId();
  WiFi.setHostname(hostName.c_str());
#endif
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin();

  const uint32_t started = millis();
  while (WiFi.status() != WL_CONNECTED && uint32_t(millis() - started) < CONNECT_TIMEOUT_MS) {
    delay(250);
    yield();
  }

  wasConnected_ = WiFi.status() == WL_CONNECTED;
  if (wasConnected_) {
    log(String(F("Wi-Fi conectado a '")) + WiFi.SSID() + F("' · IP ") + WiFi.localIP().toString());
  } else {
    log(F("Wi-Fi doméstico no disponible; iniciando AP de recuperación"));
    startRecoveryAP();
  }

  nonce_.reserve(16);
  for (uint8_t i = 0; i < 4; ++i) {
    char part[5];
    snprintf(part, sizeof(part), "%04x", uint16_t(hardwareRandom()));
    nonce_ += part;
  }

  ota_.onEvent([this](const String &message) { log(message); });
  registerRoutes();
  ota_.begin();
  server_.on("/update", HTTP_GET, [this]() {
    server_.sendHeader("Cache-Control", "no-store");
    server_.send_P(200, "text/html; charset=utf-8", PORTAL_PAGE, sizeof(PORTAL_PAGE) - 1);
  });
  server_.begin();
  log(F("HTTP activo en puerto 80; OTA disponible"));
}

void ESPowerPortal::registerRoutes() {
  server_.on("/update/api/status", HTTP_GET, [this]() {
    JsonDocument doc;
    const bool online = connected();
    doc["nonce"] = nonce_;
    doc["connected"] = online;
    doc["ssid"] = online ? WiFi.SSID() : "";
    doc["ip"] = online ? WiFi.localIP().toString() : "";
    doc["gateway"] = online ? WiFi.gatewayIP().toString() : "";
    doc["ap"] = apStarted_;
    doc["apName"] = String("ESPower-Portal-") + deviceId();
    doc["apIp"] = WiFi.softAPIP().toString();
    doc["rssi"] = online ? WiFi.RSSI() : 0;
    doc["uptime"] = millis() / 1000;
    doc["freeHeap"] = ESP.getFreeHeap();
    doc["chipId"] = deviceId();
    doc["mac"] = WiFi.macAddress();
    doc["resetReason"] = ESP.getResetReason();
    String body;
    serializeJson(doc, body);
    server_.sendHeader("Cache-Control", "no-store");
    server_.send(200, "application/json; charset=utf-8", body);
  });

  server_.on("/update/api/wifi", HTTP_POST, [this]() {
    if (!requestAllowed()) { sendMessage(403, F("Recarga el portal e inténtalo otra vez.")); return; }
    String ssid = server_.arg("ssid");
    String password = server_.arg("password");
    ssid.trim();
    if (!ssid.length() || ssid.length() > 32 || password.length() > 64) {
      sendMessage(400, F("Revisa el nombre de red y la contraseña."));
      return;
    }
    pendingSsid_ = ssid;
    pendingPassword_ = password;
    wifiPending_ = true;
    wifiApplyAt_ = millis();
    log(String(F("Wi-Fi: credenciales nuevas solicitadas para '")) + ssid + F("' (contraseña omitida)"));
    const String host = String("ESPower-") + deviceId();
    sendMessage(200, String(F("Red guardada. Reiniciando; busca la IP o el nombre ")) + host +
                     F(" en el router. Si no conecta, volverá el AP de recuperación."));
  });

  server_.on("/update/api/logs", HTTP_GET, [this]() {
    server_.sendHeader("Cache-Control", "no-store");
    server_.send(200, "text/plain; charset=utf-8", log_);
  });
  server_.on("/update/api/logs/clear", HTTP_POST, [this]() {
    if (!requestAllowed()) { sendMessage(403, F("Recarga el portal e inténtalo otra vez.")); return; }
    log_ = "";
    log(F("Registro limpiado desde el portal"));
    sendMessage(200, F("Registro limpiado."));
  });
  server_.on("/update/api/restart", HTTP_POST, [this]() {
    if (!requestAllowed()) { sendMessage(403, F("Recarga el portal e inténtalo otra vez.")); return; }
    log(F("Reinicio solicitado desde el portal"));
    sendMessage(200, F("Reinicio solicitado. El portal volverá a estar disponible al terminar."));
    wifiRestartAt_ = millis() + 1200;
  });
}

void ESPowerPortal::handle() {
  server_.handleClient();
  ota_.service();
  if (ota_.shouldPauseApplication()) { yield(); return; }
  serviceWiFi();
}

void ESPowerPortal::serviceWiFi() {
  if (wifiPending_ && uint32_t(millis() - wifiApplyAt_) >= 500) {
    wifiPending_ = false;
    log(String(F("Wi-Fi: guardando red '")) + pendingSsid_ + F("' y reiniciando"));
    WiFi.mode(WIFI_STA);
    apStarted_ = false;
    WiFi.persistent(true);
    WiFi.begin(pendingSsid_.c_str(), pendingPassword_.c_str());
    WiFi.persistent(false);
    pendingSsid_ = "";
    pendingPassword_ = "";
    wifiRestartAt_ = millis() + 1000;
  }
  if (wifiRestartAt_ && int32_t(millis() - wifiRestartAt_) >= 0) ESP.restart();

  const bool online = connected();
  if (online && !wasConnected_) {
    log(String(F("Wi-Fi reconectado a '")) + WiFi.SSID() + F("' · IP ") + WiFi.localIP().toString());
    disconnectedAt_ = 0;
  } else if (!online && wasConnected_) {
    disconnectedAt_ = millis();
    log(F("Wi-Fi perdido; esperando 30 s antes de activar el AP de recuperación"));
  }
  if (!online && !apStarted_ && disconnectedAt_ && uint32_t(millis() - disconnectedAt_) >= RECOVERY_DELAY_MS) {
    log(F("Wi-Fi sin conexión durante 30 s; activando AP de recuperación"));
    startRecoveryAP();
  }
  wasConnected_ = online;
}

void ESPowerPortal::startRecoveryAP() {
  if (apStarted_) return;
  WiFi.mode(WIFI_AP);
  const String name = String("ESPower-Portal-") + deviceId();
  apStarted_ = WiFi.softAP(name.c_str());
  log(String(F("AP de recuperación ")) + (apStarted_ ? F("activo: ") : F("falló: ")) +
      name + F(" · IP ") + WiFi.softAPIP().toString());
}

bool ESPowerPortal::requestAllowed() {
  return server_.arg("nonce") == nonce_;
}

void ESPowerPortal::sendMessage(int status, const String &message) {
  JsonDocument doc;
  doc["message"] = message;
  String body;
  serializeJson(doc, body);
  server_.sendHeader("Cache-Control", "no-store");
  server_.send(status, "application/json; charset=utf-8", body);
}

bool ESPowerPortal::shouldPauseApplication() const {
  return ota_.shouldPauseApplication() || wifiRestartAt_ != 0;
}

void ESPowerPortal::log(const String &message) {
  const String line = String("[") + String(millis() / 1000) + F("s] ") + message;
  Serial.println(line);
  log_ += line + '\n';
  if (log_.length() > LOG_LIMIT) {
    const size_t trimAt = log_.length() - LOG_LIMIT;
    const int lineEnd = log_.indexOf('\n', trimAt);
    log_.remove(0, lineEnd < 0 ? trimAt : size_t(lineEnd + 1));
  }
}

void ESPowerPortal::onUploadStart(std::function<void()> callback) {
  ota_.onUploadStart(callback);
}

ESPowerWebServer &ESPowerPortal::server() { return server_; }
bool ESPowerPortal::connected() const { return WiFi.status() == WL_CONNECTED; }
IPAddress ESPowerPortal::localIP() const { return connected() ? WiFi.localIP() : WiFi.softAPIP(); }
