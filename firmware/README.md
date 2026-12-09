# Firmware de Aircontrol Pro

Los nombres de carpetas y símbolos ESPower se conservan para compatibilidad. Cada sketch con Firebase incluye un `config.example.h`: cópialo a `config.h`, rellénalo localmente y no lo publiques. No se incluyen binarios porque pueden incorporar credenciales.

## Dos circuitos independientes

El **circuito de control IR** utiliza un ESP8266 junto al aire para aprender y emitir señales. El **circuito de consumo** utiliza un ESP32 con SCT-013 y ZMPT101B para medir la alimentación eléctrica. Ambos intercambian sus datos con Firebase por WiFi; el ESP8266 no calcula el consumo.

Consulta el [diagrama y la fotografía del controlador](../README.md#dos-circuitos-un-mismo-sistema). Para la explicación detallada del circuito de medición, acondicionamiento, calibración y cálculo de kWh, dirígete al proyecto [ESPower](https://github.com/lanuzadev/espower), en particular a sus guías de [circuito](https://github.com/lanuzadev/espower/blob/main/docs/CIRCUITO.md) y [medición y fórmulas](https://github.com/lanuzadev/espower/blob/main/docs/FIRMWARE.md#medición-y-fórmulas). Las variantes de medidor incluidas aquí implementan el contrato de datos de Aircontrol Pro; no copies rutas ni constantes de otro montaje sin adaptarlas.

## Variantes incluidas

| Carpeta | Uso |
|---|---|
| [ESPowerIRController](ESPowerIRController/README.md) | Control IR principal ESP8266, aprendizaje RAW y cola persistente |
| [ESPower_IR_WebOTA](ESPower_IR_WebOTA/README.md) | Variante del controlador con portal/actualización web |
| [ESPower_IR_PortalUpdater](ESPower_IR_PortalUpdater/README.md) | Portal y cargador OTA sin medición ni control Firebase |
| [ESPowerMeter](ESPowerMeter/README.md) | ESP32 clásico, SCT-013-000, ZMPT101B y OLED SSD1306 |
| [ESPowerMeter_C3MiniOLED](ESPowerMeter_C3MiniOLED/README.md) | Variante ESP32-C3 con pantalla OLED; revisar pinout y bus |
| [ESPowerSimulator](ESPowerSimulator/README.md) | Datos ficticios para integración, sin lectura física de sensores |
| [ESPowerPortal](ESPowerPortal/README.md) | Biblioteca reutilizable de portal y OTA, con ejemplos |

## ESP8266

Core 3.1.2, ArduinoJson 7 e IRremoteESP8266. Para el controlador principal: CPU 160 MHz, MMU `16KB cache + 48KB IRAM and 2nd Heap (shared)`, Flash 4 MB / FS 1 MB si esa es la capacidad real y borrado Only Sketch para conservar identidad y archivos. El perfil MMU es obligatorio para alojar los búferes TLS.

GPIO actuales del controlador: emisor GPIO5/D1, receptor GPIO2/D4 y pulsador opcional GPIO16/D0. GPIO16 requiere resistencia externa de 10 kΩ a 3,3 V; GPIO2 debe mantenerse alto al arrancar. El emisor necesita transistor y resistencia. Verifica las instrucciones de cada variante antes de cablear.

Los campos API_KEY y DATABASE o DATABASE_URL identifican tu proyecto. El ESP8266 crea su identidad propia y se enlaza con el código temporal; no introduzcas el usuario administrador en él. Si quieres que el enlace Abrir app del portal lleve a tu instalación, cambia el dominio de ejemplo en su portal.html y regenera portal_page.h antes de compilar.

## ESP32

Usa una cuenta exclusiva con claims por medidor. El SCT-013-000 de salida de corriente requiere su resistencia de carga permanente; revisa la variante exacta. El ZMPT101B conectado a red debe instalarse con aislamiento y protecciones, y la salida ADC nunca debe exceder los límites de la placa. La calibración es obligatoria antes de confiar en vatios o kWh. El proyecto no certifica medición fiscal.

## Generar y comprobar

```bash
node firmware/generate-portal.cjs
node firmware/generate-portal-updater.cjs
node firmware/sync-esp8266-portal-module.cjs
```

El conversor RAW tiene comprobaciones constexpr en `firmware/raw-capture-test.cpp`. Compílalo con C++17 y `-fsyntax-only`. Cada proyecto Arduino debe compilarse con su placa y bibliotecas correspondientes; la prueba web no sustituye recepción IR ni calibración física.
