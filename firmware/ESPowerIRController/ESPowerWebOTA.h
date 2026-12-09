#pragma once

#include <Arduino.h>
#include <ESP8266WebServer.h>
#include <Updater.h>
#include <functional>

// Reusable handler for the existing portal HTTP server. No second web server
// or authentication layer is created; callers keep servicing the same server.
class ESPowerWebOTA {
 public:
  explicit ESPowerWebOTA(ESP8266WebServer &server) : server_(server) {}

  void onUploadStart(std::function<void()> callback) { onUploadStart_ = callback; }
  void onEvent(std::function<void(const String &)> callback) { onEvent_ = callback; }

  void begin() {
    server_.on("/update", HTTP_GET, [this]() {
      server_.sendHeader("Location", "/", true);
      server_.send(303, "text/plain", "La actualización está en el portal principal.");
    });
    server_.on("/update", HTTP_POST, [this]() {
      const bool ok = !failed_ && !Update.hasError() && Update.isFinished();
      server_.sendHeader("Connection", "close");
      server_.send(ok ? 200 : 500, "text/plain; charset=utf-8",
                   ok ? "Firmware recibido. Reiniciando..."
                      : "No se pudo instalar el firmware. Revisa el archivo y el espacio OTA.");
      server_.client().flush();
      emit(ok ? F("OTA: carga completada; reiniciando") : F("OTA: carga fallida; revisa Serial"));
      uploading_ = false;
      if (ok) restartAt_ = millis();
    }, [this]() { handleUpload(); });
  }

  void handleUpload() {
    HTTPUpload &upload = server_.upload();
    if (upload.status == UPLOAD_FILE_START) {
      uploading_ = true;
      failed_ = false;
      emit(String(F("OTA: iniciando carga ")) + upload.filename);
      if (onUploadStart_) onUploadStart_();

      uint32_t space = ESP.getFreeSketchSpace();
      if (space > 0x1000) space = (space - 0x1000) & 0xFFFFF000;
      else space = 0;
      if (!space || !Update.begin(space, U_FLASH)) {
        failed_ = true;
        emit(F("OTA: no se pudo iniciar Update.begin"));
        Update.printError(Serial);
      } else {
        emit(String(F("OTA: espacio disponible ")) + String(space) + F(" bytes"));
      }
    } else if (upload.status == UPLOAD_FILE_WRITE) {
      if (!failed_ && Update.write(upload.buf, upload.currentSize) != upload.currentSize) {
        failed_ = true;
        emit(F("OTA: error al escribir el bloque de firmware"));
        Update.printError(Serial);
      }
    } else if (upload.status == UPLOAD_FILE_END) {
      if (!failed_ && !Update.end(true)) {
        failed_ = true;
        emit(F("OTA: imagen rechazada al finalizar"));
        Update.printError(Serial);
      } else if (!failed_) {
        emit(String(F("OTA: imagen recibida, ")) + String(upload.totalSize) + F(" bytes"));
      }
    } else if (upload.status == UPLOAD_FILE_ABORTED) {
      Update.end(false);
      failed_ = true;
      uploading_ = false;
      emit(F("OTA: carga cancelada"));
    }
    yield();
  }

  void service() {
    if (restartAt_ && uint32_t(millis() - restartAt_) >= 1000) ESP.restart();
  }

  bool shouldPauseApplication() const { return uploading_ || restartAt_ != 0; }

 private:
  void emit(const String &message) {
    if (onEvent_) onEvent_(message);
    else Serial.println(message);
  }

  ESP8266WebServer &server_;
  std::function<void()> onUploadStart_;
  std::function<void(const String &)> onEvent_;
  bool uploading_ = false;
  bool failed_ = false;
  uint32_t restartAt_ = 0;
};
