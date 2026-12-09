# Medidor ESP32-C3 Mini OLED de ESPower

Esta copia adapta el medidor ESPower al **ESP32-C3 Mini OLED con pantalla SSD1306 de 72×40 píxeles (0,41–0,42″)**. Conserva la lógica de medición, calibración, Firebase y acumulación energética. Mide **un aire acondicionado en 220–240 V** con un SCT-013-000 **100 A:50 mA** y un ZMPT101B alimentado a 3,3 V. Publica `telemetry/{deviceId}` y `daily/{deviceId}_YYYY-MM-DD` en la Realtime Database existente. El ESP8266 sigue encargado del IR.

## Conexiones previstas

| Elemento | ESP32-C3 Mini OLED | Condición |
|---|---|---|
| SCT-013-000 | GPIO0 (ADC) | Resistencia de carga **18 Ω** entre los dos cables del SCT; punto medio de 1,65 V en uno de ellos; el otro va a GPIO0. |
| ZMPT101B | GPIO1 (ADC) | VCC a 3,3 V, GND común y OUT a GPIO1. Verifica que OUT nunca baje de 0 V ni supere 3,3 V. |
| OLED integrada SSD1306 | SDA GPIO5, SCL GPIO6 | Bus I²C interno de la placa. Dirección `0x3C` por defecto. No requiere cableado externo. |

Para el punto medio del SCT: divisor de dos resistencias iguales de 10 kΩ entre 3,3 V y GND, con condensador de 10 µF entre el punto medio y GND. La resistencia de 18 Ω, preferiblemente 1 % y al menos 0,25 W, va **permanentemente conectada entre los terminales del SCT**. No conectes un SCT de salida de corriente a un conductor energizado con el secundario abierto. La pinza abraza **solo uno** de los conductores del aire, nunca ambos juntos.

El ZMPT101B se conecta al circuito de red eléctrica y requiere montaje aislado y protegido. El rango útil de las entradas ADC del ESP32-C3 a 11 dB es aproximadamente 0–2,5 V. Antes de conectar OUT al GPIO1, mide el rango de salida con el módulo alimentado a 3,3 V y ajusta su potenciómetro para mantener la señal dentro de ese rango. GPIO0 y GPIO1 son las entradas ADC usadas por esta copia; GPIO5 y GPIO6 quedan reservados para la pantalla.

Fuentes técnicas: [interfaz y cálculo del burden del SCT](https://docs.openenergymonitor.org/electricity-monitoring/ct-sensors/interface-with-arduino.html), [instalación del transformador de corriente](https://docs.openenergymonitor.org/electricity-monitoring/ct-sensors/installation.html), [ADC del ESP32](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/adc.html).

## Preparación

1. Instala el core **ESP32 de Espressif**, ArduinoJson 7 y U8g2.
2. Crea en Firebase Authentication una cuenta **exclusiva para este medidor**. Registra el aire en la app y obtén su `deviceId` y el UID del propietario. Desde la carpeta raíz del proyecto, con Firebase CLI autenticado, ejecuta `node scripts/provision-device.cjs UID_CUENTA_ESP32 UID_PROPIETARIO ID_AIRE`.
3. Rellena `WIFI_SSID`, `WIFI_PASSWORD`, `DEVICE_EMAIL`, `DEVICE_PASSWORD`, `OWNER_UID` y `DEVICE_ID` en `config.h` (creado desde [config.example.h](config.example.h)). Usa el **ID del nodo del aire**, no el campo `hardwareId`. Mantén esa copia de `config.h` privada.
4. Abre `ESPowerMeter_C3MiniOLED.ino` en Arduino IDE con `config.h` y `root_ca.h` en la misma carpeta. Selecciona **ESP32C3 Dev Module** y carga el firmware. El controlador y la distribución están configurados para la pantalla integrada de 72×40 y el bus I²C de GPIO5/6.

## Calibración

El firmware **no publica** hasta calibrar el ZMPT. Abre el monitor serie a 115200 baudios. `STATUS` muestra el RMS de ambos ADC. Mide la tensión de red con un multímetro fiable y envía, por ejemplo, `CALV 230.0` (sustituye 230.0 por la lectura real). El factor se guarda en NVS. Para afinar el SCT, enciende una carga estable, compara con una pinza amperimétrica de referencia y envía `CALI 5.25` con la corriente real. El valor inicial del SCT usa la relación nominal 2000:1 y el burden de 18 Ω.

El código calcula Vrms, Irms y potencia activa a partir de muestras simultáneas **aproximadas**; los canales se leen consecutivamente. El ZMPT y el ADC pueden introducir desfase y error de ganancia, así que compara los vatios y kWh contra un medidor de energía de referencia antes de usar la lectura para facturación o decisiones automáticas. Si el ADC se recorta o la tensión calculada queda fuera de 180–260 V, la muestra se descarta.

Publica cada 15 s y guarda los acumulados en NVS aproximadamente cada minuto. Un corte abrupto puede perder hasta el intervalo desde el último guardado. `onSeconds` cuenta tiempo con potencia medida desde `ON_THRESHOLD_W` (30 W por defecto); es una estimación de funcionamiento, no una confirmación IR. Si no hay hora válida tras reiniciar, espera NTP antes de acumular por día.
