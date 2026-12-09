# ESPowerPortal

Librería reutilizable para ESP8266 y ESP32: el mismo portal oscuro, conexión normal al Wi‑Fi doméstico, AP abierto de recuperación, diagnóstico con MAC y reinicio remoto, y carga OTA en `/update`.

## Instalar

Desde el proyecto, instala el ZIP `ESPowerPortal.zip` con **Arduino IDE → Sketch → Include Library → Add .ZIP Library**. Para instalar manualmente, descomprime esta carpeta en `Documents/Arduino/libraries/ESPowerPortal` y reinicia Arduino IDE. Requiere ESP8266 Arduino Core 3.x o Arduino-ESP32 Core 2.x/3.x y ArduinoJson 7.

La librería se incorpora al compilar cada sketch: la página y el servicio OTA quedan embebidos en ese firmware. No quedan residentes en la placa si se carga otro firmware que no use esta librería.

## Uso

Abre el ejemplo `File → Examples → ESPowerPortal → HelloWorldOTA`. Para un repetidor IR en ESP8266, abre `IRRepeaterESP8266`; ese ejemplo requiere también la librería `IRremoteESP8266`. La librería conecta a las credenciales Wi‑Fi guardadas. Si no conecta en 15 segundos, inicia `ESPower-Portal-<chipid>` en `192.168.4.1`. Si una conexión doméstica se pierde durante 30 segundos, inicia ese mismo AP de recuperación.

La aplicación puede usar la ruta raíz y cualquier otra ruta propia. El portal vive en `http://<IP>/update`; sus APIs también quedan agrupadas bajo `/update/api/...`. La misma ruta GET muestra la interfaz y la ruta POST recibe el archivo `.bin`. La página incluye configuración Wi‑Fi, diagnóstico, MAC y un control de reinicio confirmado. Las credenciales nuevas se aplican tras reiniciar.

Para compartir el servidor principal, declara `ESPowerWebServer server(80)` y `ESPowerPortal portal(server)`. Registra las rutas de la aplicación antes de `portal.begin()`, que añade las rutas `/update` y arranca el servidor compartido. También existe `ESPowerPortal portal;` para un sketch sencillo que no tenga otro servidor. En cada vuelta de `loop()`, llama `portal.handle()` y verifica `portal.shouldPauseApplication()` antes de ejecutar la aplicación. Para registrar mensajes en la consola web, usa `portal.log("mensaje")`. Para detener una tarea propia mientras se carga firmware, registra un callback con `portal.onUploadStart(...)`.

## Archivos de la librería

- `src/ESPowerPortal.h/.cpp`: integración con el servidor, conexión Wi‑Fi, AP de recuperación, APIs y diagnóstico.
- `src/ESPowerWebServer.h`: selección del servidor adecuado para cada placa.
- `src/ESPowerWebOTA.h`: receptor OTA adaptado a las APIs de cada plataforma.
- `src/portal_page.h`: HTML embebido que se sirve al navegador.
- `extras/portal.html`: fuente editable de la interfaz.

Si cambias `extras/portal.html`, ejecuta `node tools/generate-portal-header.cjs` y vuelve a instalar/actualizar el ZIP para que el HTML nuevo se compile dentro de los firmwares.

## Limitaciones

Cada imagen OTA reemplaza el sketch activo. Todo firmware que deba conservar el portal tiene que compilar usando esta librería. Selecciona un esquema de particiones con OTA y genera un `.bin` para la placa destino; un binario ESP8266 no sirve para ESP32 ni al revés.

El portal y el AP de recuperación no tienen autenticación. Cualquier dispositivo con acceso a la red del portal puede intentar cambiar Wi‑Fi o firmware.
