# ESPower IR 1.0.9 — configuración desde el teléfono

Firmware para el ESP8266 que controla IR, independiente de la ESP32 medidora. Conserva la identidad Firebase y el enlace existentes. No introducir la cuenta ni contraseña del propietario en el sketch.

## Configuración obligatoria en Arduino IDE

- Core ESP8266 3.1.2, NodeMCU ESP-12E (o la placa ESP8266 correspondiente).
- Flash Size: **4MB (FS:1MB OTA:~1019KB)** para placas con 4 MB reales.
- MMU: **16KB cache + 48KB IRAM and 2nd Heap (shared)**.
- Non-32-Bit Access: **Byte/Word access to IRAM/PROGMEM (very slow)**. El soporte de acceso se habilita también con la MMU compartida.
- CPU Frequency: **160 MHz** (el firmware también activa esa frecuencia al iniciar, siguiendo la recomendación de BearSSL).
- Erase Flash: **Only Sketch** para conservar identidad y archivos.
- Bibliotecas: ArduinoJson 7.4.3 e IRremoteESP8266 2.9.0. WiFiManager ya no es necesario.

Copia `config.example.h` a `config.h` y completa la configuración privada. Mantén `root_ca.h`, `portal_page.h` y `raw_capture.h` junto al `.ino`. El perfil recomendado se compila para NodeMCU, 4 MB / FS 1 MB con segundo heap. No cargarlo en una ESP32 ni en una placa con otra capacidad real de flash.

La versión anterior destinaba los búferes TLS a la RAM principal. Este perfil permite que BearSSL use el segundo heap para sus búferes de entrada y salida. Conserva el búfer RX de 16 KB y la validación de certificados HTTPS. El firmware verifica el espacio en ambos heaps antes de conectar y rechaza compilar sin el perfil MMU requerido.

## Conexiones actuales

Se mantienen los GPIO configurados en tu sketch:

| Función | GPIO | NodeMCU / Wemos |
|---|---:|---|
| Emisor IR mediante transistor y resistencias | 5 | D1 |
| Receptor IR demodulado de 38 kHz | 2 | D4 |
| Pulsador opcional a GND, mantener 3 segundos | 16 | D0 |

GPIO16 necesita una **resistencia externa de 10 kΩ a 3,3 V**; no tiene pull-up interno compatible con INPUT_PULLUP. GPIO2 debe permanecer alto durante el arranque: comprueba que el receptor no lo fuerce a GND al encender. Alimenta el receptor a 3,3 V y usa GND común. El emisor de alta corriente requiere transistor y resistencia; no conectarlo directamente al GPIO.

## Enlazar sin monitor serial

1. Carga el firmware conservando la flash existente. Conecta el teléfono a **ESPower-IR-…**, una red **abierta, sin contraseña**, que aparece en la configuración inicial o si pierde WiFi durante 45 segundos.
2. Abre **http://192.168.4.1** si el portal no aparece. Mantén la conexión aunque el teléfono indique que no tiene Internet.
3. Si LittleFS no se puede montar, el portal ofrece inicializarlo con confirmación explícita. Esto borra solo los archivos locales del ESP8266, incluyendo su identidad; no borra Firebase. No inicializa automáticamente almacenamiento existente.
4. Para cambiar de WiFi, deja desmarcado **Mantener la red guardada** e introduce el nombre y la contraseña de la nueva red. Usa **Ver** para comprobar la contraseña antes de guardar. El portal indica si sigue conectando o si no pudo conectarse; en ese caso permanece disponible para corregir los datos. Si solo necesitas introducir un nuevo código de enlace, marca **Mantener la red guardada**. Genera el código en Equipos → Configuración → Equipo; sus seis dígitos conservan los ceros iniciales.
5. El circuito se conecta a tu WiFi mientras mantiene la red AP y muestra su **UID** en el portal. Copia el UID, vuelve a tu WiFi, abre ESPower y compara el UID completo de la solicitud antes de confirmar el enlace.
6. La AP se apaga aproximadamente 20 segundos después de recibir la asignación confirmada. Si abres el portal en un equipo ya vinculado, permanece hasta cinco minutos; un equipo sin enlace mantiene el portal abierto.

Para reconfigurar, mantén el pulsador D0 tres segundos y abre la red **ESPower-IR-…**. Al guardar una red nueva, el portal permanece abierto hasta cinco minutos después de conectar, para que puedas comprobar el resultado. Para trasladar el circuito a otro aire, desvincúlalo primero en la app. CONFIG/STATUS siguen disponibles para desarrollo, pero no hacen falta en el uso normal.

El diagnóstico se consulta desde la red de casa mediante la IP del circuito. La configuración de Wi‑Fi y la carga OTA están disponibles desde la AP o desde la red de casa. La carga no pide contraseña: cualquier dispositivo con acceso HTTP al ESP8266 puede reemplazar el firmware. Para exponerlo desde Internet, el router debe reenviar el puerto 80 al dispositivo. La inicialización de LittleFS sigue limitada al modo AP. No sirve archivos de LittleFS.

## Actualizar firmware por Wi‑Fi

La opción **Actualizar firmware** aparece en esta misma pantalla, tanto al entrar por la AP como desde la red de casa. En la AP abre `http://192.168.4.1`; en Wi‑Fi usa la IP del ESP8266. Selecciona el `.bin` compilado para tu modelo ESP8266 y espera el mensaje de reinicio antes de desconectar la alimentación. La actualización conserva LittleFS y la identidad del circuito. La primera instalación debe hacerse por USB/serial. No uses un binario de ESP32 ni de otra distribución de flash.

## Mapeos, horarios y recuperación

En Mapeo del control, selecciona Aprender botón, apunta el mando al receptor y pulsa una vez el botón sin mantenerlo. El búfer admite 1024 tiempos. Durante la escucha se pausan HTTPS, la presencia y la sincronización para no bloquear el bucle; se reanudan al capturar o vencer la orden (hasta dos minutos). El portal y el monitor informan cuándo se recibe una captura, su longitud, desbordamiento y fallo de subida. El monitor a 115200 baudios imprime el protocolo, bits, valor HEX o estado AC y la lista completa RAW en microsegundos. La lista RAW es el dato que se guarda y reproduce, incluso para protocolos desconocidos. La app sigue la orden de aprendizaje y muestra sus errores sin esperar dos minutos. Se guarda la captura RAW de 38 kHz con su nombre e icono. El estado climate indica la consigna emitida, no la temperatura medida ni la recepción física del aire.

Los horarios y señales se guardan en LittleFS y se sincronizan cada dos minutos. Deben estar mapeadas las combinaciones correspondientes. El controlador ejecuta los horarios con la app cerrada y puede seguir usando los archivos guardados si pierde WiFi con hora válida. Tras reiniciar necesita NTP; no tiene RTC de respaldo. No ejecuta minutos pasados. Un diario persistente evita repetir automáticamente órdenes inciertas después de un corte.

El portal muestra conexión, hora, UID, memoria de ambos heaps y errores HTTPS/Firebase. La versión 1.0.4 espera hasta 20 segundos sin respuesta HTTP, identifica la operación que falla y solo presenta un error TLS cuando BearSSL registra un código distinto de cero. No consume el intento de enlace si no consigue consultar primero la asignación; tras una respuesta perdida al enviar una solicitud, comprueba la app y genera otro código si no aparece. Si falla TLS, consulta ese diagnóstico. Mantén alimentación estable y el perfil MMU indicado. No formatees para actualizar: perderías la identidad del circuito.

La compilación y la comprobación del portal no sustituyen las pruebas físicas de WiFi, TLS e IR en tu placa.

Referencias: [MMU ESP8266](https://arduino-esp8266.readthedocs.io/en/stable/mmu.html), [BearSSL ESP8266](https://arduino-esp8266.readthedocs.io/en/stable/esp8266wifi/bearssl-client-secure-class.html), [IRremoteESP8266](https://github.com/crankyoldgit/IRremoteESP8266).




## Recuperación y memoria en 1.0.6

La captura se normaliza y escribe por bloques en LittleFS; no se crea un array RAW auxiliar ni se mantienen varias copias grandes del JSON. El conteo y la conversión usan los mismos índices y dividen las duraciones mayores de 65535 us sin exceder la capacidad. Se prueba el conversor real mediante las comprobaciones constexpr de `firmware/raw-capture-test.cpp`.

La subida y la confirmación son etapas separadas, ejecutadas desde loop después de liberar los datos y la conexión de la etapa anterior. Los archivos reservados `/capture-job.json`, `/capture-data.json` y `/pending-ack.json` permiten reanudar un trabajo después de reiniciar. Los reintentos de subida/confirmación no vuelven a capturar ni emiten IR. Solo se reanudan trabajos de la misma cuenta y aire, tras verificar la asignación; desvincular descarta esos trabajos locales.

Se solicitan respuestas Firebase silenciosas (204) para no devolver todo el RAW tras guardarlo. Las sesiones TLS por servidor se conservan únicamente en RAM para reducir renegociaciones; se mantienen certificados y búfer RX de 16 KB. El diagnóstico incluye el mínimo de pila libre y el uso de la pila TLS durante la subida. Estas medidas no equivalen a una prueba física de estabilidad: debe confirmarse con capturas y reconexiones repetidas en la placa.

## Latencia de botones en 1.0.7

Las órdenes de botón y climate emiten IR desde la copia local de la señal en LittleFS: ya no se descarga el mapeo de Firebase en cada pulsación, eliminando un viaje HTTPS completo (~1–3 s) del camino crítico. Solo se descarga si la señal falta o está ilegible. Cada dos minutos un índice superficial de `/mappings` precarga todas las señales (botones y estados); tras aprender, la captura confirmada en el servidor pasa a ser la copia local; y al desvincular o cambiar de aire se borra la caché de señales para no conservar mapeos obsoletos. Además, tras confirmar cada orden se sondea de inmediato por si hay otra en cola. El camino típico queda en la espera del sondeo (≤1 s) más el GET de órdenes (~1 s).

## Redes inestables en 1.0.8

Los sondeos, la presencia, el enlace y las descargas de señales usan un tiempo de espera de 8 s: en redes con pérdida (RSSI bajo) un intento muerto ya no congela el bucle durante 20–34 s, sino que falla rápido y deja paso al siguiente sondeo. Las subidas de capturas conservan 20 s para no abortar aprendizajes en conexiones lentas. Además, la precarga de señales se entrelaza con el sondeo de órdenes: tras cada descarga se fuerza un sondeo inmediato, de modo que llenar la caché no retrasa las pulsaciones durante el calentamiento.

## Prioridad a las órdenes en 1.0.9

El firmware cuenta los fallos de red consecutivos (errores de transporte o 5xx; no los 4xx de autenticación). Con dos o más fallos seguidos se considera la red en mal estado y las tareas no urgentes se apartan del camino de las órdenes: la precarga de señales se suspende hasta el próximo ciclo, la presencia pasa de 20 s a ~60 s, la comprobación de enlace estando enlazado de 60 s a ~120 s y la sincronización de horarios de 2 min a ~5 min. El sondeo de órdenes mantiene su ritmo: es el camino crítico. La precarga también tiene un cupo de seis descargas por pase para acotar el calentamiento. Estas medidas acotan la latencia con red mala, pero no la eliminan: con RSSI por debajo de −75 dBm la pérdida de paquetes seguirá dominando; mejorar la cobertura WiFi del circuito es lo que más reduce la latencia real.
