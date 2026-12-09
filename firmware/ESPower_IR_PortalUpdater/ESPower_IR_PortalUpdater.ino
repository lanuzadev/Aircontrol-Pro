// ESPower ESP8266 portal-only firmware: Wi-Fi setup and open Web OTA.
#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <Hash.h>
#include <ArduinoJson.h>
#include <time.h>
#include "ESPowerWebOTA.h"
#include "portal_page.h"

ESP8266WebServer portalServer(80);
ESPowerWebOTA webOta(portalServer);
String portalNonce;
String pendingSsid, pendingPassword;
bool wifiPending = false;
uint32_t wifiApplyAt = 0;
bool apStarted = false;
uint32_t wifiDisconnectedAt = 0;
uint32_t wifiRestartAt = 0;
String diagnosticLog;
const size_t DIAGNOSTIC_LOG_LIMIT = 3000;

void recordLog(const String &message) {
  String line = "[" + String(millis() / 1000) + "s] " + message;
  Serial.println(line);
  diagnosticLog += line + "\n";
  if (diagnosticLog.length() > DIAGNOSTIC_LOG_LIMIT) {
    size_t trimAt = diagnosticLog.length() - DIAGNOSTIC_LOG_LIMIT;
    int lineEnd = diagnosticLog.indexOf('\n', trimAt);
    diagnosticLog.remove(0, lineEnd < 0 ? trimAt : size_t(lineEnd + 1));
  }
}

String makeNonce() {
  String value;
  value.reserve(16);
  for (uint8_t i = 0; i < 4; ++i) {
    char byteHex[5];
    snprintf(byteHex, sizeof(byteHex), "%04x", uint16_t(ESP.random()));
    value += byteHex;
  }
  return value;
}

void sendMessage(int status, const String &message) {
  JsonDocument doc;
  doc["message"] = message;
  String body;
  serializeJson(doc, body);
  portalServer.sendHeader("Cache-Control", "no-store");
  portalServer.send(status, "application/json; charset=utf-8", body);
}

void startRecoveryAP() {
  if (apStarted) return;
  WiFi.mode(WIFI_AP);
  String apName = "ESPower-Portal-" + String(ESP.getChipId(), HEX);
  apStarted = WiFi.softAP(apName.c_str());
  recordLog(String(F("AP de recuperación: ")) + (apStarted ? F("activa ") : F("falló ")) + apName + F(" · IP ") + WiFi.softAPIP().toString());
}

bool portalRequestAllowed() {
  return portalServer.arg("nonce") == portalNonce;
}

void startPortal() {
  portalNonce = makeNonce();
  portalServer.on("/api/status", HTTP_GET, []() {
    JsonDocument doc;
    doc["nonce"] = portalNonce;
    doc["connected"] = WiFi.status() == WL_CONNECTED;
    doc["ssid"] = WiFi.status() == WL_CONNECTED ? WiFi.SSID() : "";
    doc["ip"] = WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString() : "";
    doc["gateway"] = WiFi.status() == WL_CONNECTED ? WiFi.gatewayIP().toString() : "";
    doc["ap"] = apStarted;
    doc["apName"] = String("ESPower-Portal-") + String(ESP.getChipId(), HEX);
    doc["apIp"] = WiFi.softAPIP().toString();
    doc["rssi"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
    doc["uptime"] = millis() / 1000;
    doc["freeHeap"] = ESP.getFreeHeap();
    doc["chipId"] = String(ESP.getChipId(), HEX);
    doc["resetReason"] = ESP.getResetReason();
    String body;
    serializeJson(doc, body);
    portalServer.sendHeader("Cache-Control", "no-store");
    portalServer.send(200, "application/json; charset=utf-8", body);
  });

  portalServer.on("/api/wifi", HTTP_POST, []() {
    if (!portalRequestAllowed()) { sendMessage(403, F("Recarga el portal e inténtalo otra vez.")); return; }
    String ssid = portalServer.arg("ssid");
    String password = portalServer.arg("password");
    ssid.trim();
    if (!ssid.length() || ssid.length() > 32 || password.length() > 64) {
      sendMessage(400, F("Revisa el nombre de red y la contraseña."));
      return;
    }
    pendingSsid = ssid;
    pendingPassword = password;
    wifiPending = true;
    wifiApplyAt = millis();
    recordLog(String(F("Wi-Fi: nueva configuración solicitada para '")) + ssid + F("' (contraseña omitida del registro)"));
    String hostName = "ESPower-" + String(ESP.getChipId(), HEX);
    sendMessage(200, String(F("Red guardada. El ESP8266 se reiniciará; si conecta, busca la IP o el nombre ")) + hostName + F(" en el router. Si falla, volverá la red de recuperación."));
  });

  portalServer.on("/api/logs", HTTP_GET, []() {
    portalServer.sendHeader("Cache-Control", "no-store");
    portalServer.send(200, "text/plain; charset=utf-8", diagnosticLog);
  });
  portalServer.on("/api/logs/clear", HTTP_POST, []() {
    if (!portalRequestAllowed()) { sendMessage(403, F("Recarga el portal e inténtalo otra vez.")); return; }
    diagnosticLog = "";
    recordLog(F("Registro limpiado desde el portal"));
    sendMessage(200, F("Registro limpiado."));
  });

  webOta.onEvent([](const String &message) { recordLog(message); });
  webOta.begin();
  portalServer.onNotFound([]() {
    portalServer.sendHeader("Cache-Control", "no-store");
    portalServer.send_P(200, "text/html; charset=utf-8", PORTAL_PAGE);
  });
  portalServer.begin();
}

void setup() {
  Serial.begin(115200);
  diagnosticLog.reserve(DIAGNOSTIC_LOG_LIMIT + 128);
  recordLog(String(F("Arranque: ")) + ESP.getResetReason());
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  String hostName = "ESPower-" + String(ESP.getChipId(), HEX);
  WiFi.hostname(hostName);
  recordLog(F("STA: buscando la red Wi-Fi guardada (límite 15 s)"));
  WiFi.begin();  // Reutiliza las credenciales guardadas, si existen.
  uint32_t connectStarted = millis();
  while (WiFi.status() != WL_CONNECTED && uint32_t(millis() - connectStarted) < 15000) {
    delay(250);
    if (uint32_t(millis() - connectStarted) >= 5000 && uint32_t(millis() - connectStarted) < 5250) {
      recordLog(F("STA: todavía intentando conectar"));
    }
    yield();
  }
  if (WiFi.status() == WL_CONNECTED) {
    recordLog(String(F("STA: conectado a '")) + WiFi.SSID() + F("' · IP ") + WiFi.localIP().toString() +
              String(F(" · RSSI ")) + String(WiFi.RSSI()) + F(" dBm"));
  } else {
    recordLog(F("STA: no conectó; iniciando AP solo para recuperación"));
    startRecoveryAP();
  }
  startPortal();
  recordLog(F("HTTP: portal y OTA activos en el puerto 80; sin autenticación"));
}

void loop() {
  portalServer.handleClient();
  webOta.service();
  if (webOta.shouldPauseApplication()) { yield(); return; }

  if (wifiPending && uint32_t(millis() - wifiApplyAt) >= 500) {
    wifiPending = false;
    recordLog(String(F("Wi-Fi: guardando credenciales para '")) + pendingSsid + F("' y reiniciando"));
    WiFi.mode(WIFI_STA);  // Evita mantener el AP activo mientras se aplica la nueva red.
    apStarted = false;
    WiFi.persistent(true);
    WiFi.begin(pendingSsid.c_str(), pendingPassword.c_str());
    WiFi.persistent(false);
    pendingPassword = "";
    pendingSsid = "";
    wifiRestartAt = millis() + 1000;
  }
  if (wifiRestartAt && int32_t(millis() - wifiRestartAt) >= 0) ESP.restart();

  static bool wasConnected = WiFi.status() == WL_CONNECTED;
  bool connected = WiFi.status() == WL_CONNECTED;
  if (connected && !wasConnected) {
    recordLog(String(F("STA: conectado a '")) + WiFi.SSID() + F("' · IP ") + WiFi.localIP().toString() +
              String(F(" · RSSI ")) + String(WiFi.RSSI()) + F(" dBm"));
    wifiDisconnectedAt = 0;
  } else if (!connected && wasConnected) {
    wifiDisconnectedAt = millis();
    recordLog(F("STA: conexión perdida; esperando reconexión antes de activar recuperación"));
  }
  if (!connected && !apStarted && wifiDisconnectedAt && uint32_t(millis() - wifiDisconnectedAt) >= 30000) {
    recordLog(F("STA: sin conexión durante 30 s; activando AP de recuperación"));
    startRecoveryAP();
  }
  wasConnected = connected;

  yield();
}
