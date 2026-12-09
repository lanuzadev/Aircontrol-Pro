# ESPower ESP8266 Portal Updater

Firmware independiente para configurar el Wi‑Fi y cargar imágenes `.bin` en el ESP8266 desde una sola página web. No incluye funciones IR, Firebase ni medición.

La página incluye mostrar/ocultar la contraseña y un diagnóstico plegable con IP de casa, puerta de enlace, RSSI, uptime, heap, chip ID, causa del reinicio y un registro web de eventos recientes. El registro muestra estados Wi‑Fi y etapas OTA; no lee texto arbitrario que otras aplicaciones escriban directamente al puerto Serial.

## Red y acceso

- Intenta conectarse durante 15 segundos a las credenciales guardadas por el firmware anterior. Si conecta, el AP queda apagado y el portal se usa por la IP asignada por el router.
- Si no conecta al arrancar, inicia la AP abierta `ESPower-Portal-<chipid>` en `192.168.4.1` como recuperación. Si pierde una conexión doméstica por 30 segundos, también activa ese AP.
- Al guardar credenciales nuevas, reinicia y prueba la red. Si conecta, busca la IP o el hostname `ESPower-<chipid>` en la lista de dispositivos del router; si falla, vuelve al AP de recuperación.
- El servidor usa el puerto HTTP 80, sin contraseña. Cualquier persona que pueda alcanzar el portal puede cambiar la red Wi‑Fi y subir firmware.
- Para hacerlo accesible desde Internet, además de estar en el Wi‑Fi de casa, el router tendría que exponer el puerto 80 hacia el dispositivo. Este firmware no configura el router.

## Compilación

Arduino IDE: Core ESP8266 3.1.2, placa NodeMCU ESP-12E, Flash 4 MB con partición OTA de 1 MB (`4M1M`) y ArduinoJson 7.4.3. Exporta el binario compilado y carga el `.bin` desde la sección **Actualizar firmware**. La primera instalación se hace por USB/serial. No uses Erase All Flash si necesitas conservar las credenciales Wi‑Fi guardadas.

## Límite del updater

El updater no puede quedarse ejecutándose después de instalar un firmware arbitrario: el proceso OTA de ESP8266 activa el nuevo sketch y reemplaza el que servía este portal. Los dos sketches de aplicación ESP8266 del proyecto ya incluyen `ESPowerWebOTA.h`. Para añadirlo a otro sketch, copia el archivo compartido, incluye `#include "ESPowerWebOTA.h"`, crea `ESPowerWebOTA webOta(portalServer)`, llama `webOta.begin()` antes de `portalServer.begin()`, ejecuta `webOta.service()` después de atender al servidor y devuelve temprano del `loop()` cuando `webOta.shouldPauseApplication()` sea verdadero. También debe servir el formulario OTA de `portal_page.h`. Si editas el manejador común, sincroniza las copias con `node firmware/sync-esp8266-portal-module.cjs`.

La placa no ejecuta el updater y otra aplicación a la vez; cada firmware futuro debe incluir el módulo y la pantalla de carga para que el portal siga activo después de actualizar.
