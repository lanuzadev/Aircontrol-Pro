#pragma once

#include <Arduino.h>
#if defined(ESP8266)
  #include <ESP8266WiFi.h>
#elif defined(ESP32)
  #include <WiFi.h>
#else
  #error "ESPowerPortal only supports ESP8266 and ESP32."
#endif
#include <functional>
#include "ESPowerWebServer.h"
#include "ESPowerWebOTA.h"

class ESPowerPortal {
 public:
  // Modo sencillo: la librería usa su propio servidor en el puerto 80.
  ESPowerPortal();
  // Modo integrado: comparte el servidor principal de la aplicación.
  explicit ESPowerPortal(ESPowerWebServer &server);

  // Usa las credenciales guardadas; inicia el AP solo si no conecta.
  void begin();
  // Llamar una vez en cada vuelta del loop() de la aplicación.
  void handle();
  bool shouldPauseApplication() const;

  // Añade eventos de la aplicación al diagnóstico del portal.
  void log(const String &message);
  void onUploadStart(std::function<void()> callback);

  // Permite registrar rutas propias en el mismo servidor, antes de begin().
  ESPowerWebServer &server();
  bool connected() const;
  IPAddress localIP() const;

 private:
  void registerRoutes();
  void startRecoveryAP();
  bool requestAllowed();
  void sendMessage(int status, const String &message);
  void serviceWiFi();

  ESPowerWebServer &server_;
  ESPowerWebOTA ota_;
  String nonce_;
  String log_;
  String pendingSsid_;
  String pendingPassword_;
  bool apStarted_ = false;
  bool wifiPending_ = false;
  bool wasConnected_ = false;
  uint32_t wifiApplyAt_ = 0;
  uint32_t wifiRestartAt_ = 0;
  uint32_t disconnectedAt_ = 0;
};
