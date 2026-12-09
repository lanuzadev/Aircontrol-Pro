#include <ESPowerPortal.h>

ESPowerWebServer server(80);
ESPowerPortal portal(server);

void setup() {
  Serial.begin(115200);

  // La aplicación conserva su página principal en /.
  server.on("/", []() {
    server.send(200, "text/plain; charset=utf-8", "Hello World. Portal OTA: /update");
  });

  // Registra el portal en /update y arranca este servidor compartido.
  portal.begin();
  portal.log("Aplicación Hello World iniciada");
}

void loop() {
  portal.handle();
  if (portal.shouldPauseApplication()) {
    yield();
    return;
  }

  static uint32_t lastMessage = 0;
  if (millis() - lastMessage >= 1000) {
    lastMessage = millis();
    Serial.println("Hello World");
  }
}
