#pragma once

#if defined(ESP8266)
  #include <ESP8266WebServer.h>
  using ESPowerWebServer = ESP8266WebServer;
#elif defined(ESP32)
  #include <WebServer.h>
  using ESPowerWebServer = WebServer;
#else
  #error "ESPowerPortal only supports ESP8266 and ESP32."
#endif
