# Simulador ESPower para ESP32

No necesita sensores. Publica potencia, voltaje, corriente, energía total y consumo diario cada 10 segundos. El estado simulado es encendido, frío, 24 °C. No procesa órdenes ni ejecuta horarios ni genera alertas; no confirma acciones físicas. Los datos enviados a este proyecto se mostrarán en la app publicada como lecturas, por lo que debes usar un aire dedicado a pruebas.

También envía `onSeconds` en el registro diario, para las gráficas de horas encendido. El simulador acumula tiempo con su estado fijo encendido y lo conserva localmente cada minuto. Las horas anteriores a la primera versión con ese contador no se reconstruyen ni se inventan.

## Preparación

1. Instala el paquete `esp32` de Espressif Systems y ArduinoJson **7** en Arduino IDE.
2. Desde la app, registra un aire llamado `Simulador ESP32`.
3. En Firebase Authentication crea una cuenta exclusiva para ese simulador, por ejemplo `esp32-simulador@espower.pro`. No uses la contraseña de tu cuenta personal. Copia el UID de esta cuenta.
4. Obtén el UID del propietario de la app y la clave del aire en Realtime Database: `users/UID_PROPIETARIO/devices/ID_AIRE`. La clave comienza normalmente con `-`; no es `hardwareId`.
5. Desde la carpeta Espower, con Firebase CLI autenticado como administrador, asigna permisos:

```powershell
node scripts/provision-device.cjs UID_CUENTA_ESP32 UID_PROPIETARIO ID_AIRE
```

El comando verifica que la cuenta y el aire existen y asigna los claims `ownerUid` y `deviceId`. No requiere Cloud Functions ni facturación Blaze. No agregues esta cuenta a firebase-users.json: esa lista corresponde a usuarios de la app.

## Cargar

Mantén ESPowerSimulator.ino y root_ca.h en la misma carpeta `ESPowerSimulator`. Abre el .ino y completa WIFI_SSID, WIFI_PASSWORD, DEVICE_EMAIL, DEVICE_PASSWORD, OWNER_UID y DEVICE_ID. La configuración pública del proyecto Firebase ya está incluida.

Selecciona tu modelo ESP32 y puerto, compila y carga. Monitor serie a 115200 baudios. Debes ver `SIMULADO: ... diario OK`. No se ha compilado ni probado en una placa física en esta sesión.

El sketch verifica HTTPS usando certificados públicos descargados de https://pki.goog/roots.pem y renueva su token de Authentication. No imprime tokens ni contraseñas. Guarda acumulados locales aproximadamente cada minuto; un corte abrupto puede perder ese último minuto. No recupera historia previa de Firebase: reserva ese aire para esta simulación y evita ejecutar otros simuladores sobre el mismo ID. Unos 10 minutos a 1 kW generan aproximadamente 0.17 kWh; no infla artificialmente el consumo.

Se incluyen solamente GTS Root R4 (Authentication) y GTS Root R1 (Realtime Database), verificadas contra estos endpoints, para reducir el consumo de RAM al analizar certificados. La versión inicial incluía 21 raíces y podía producir `SSL - Memory allocation failed` en placas con poca memoria libre. Reemplaza también `root_ca.h` al actualizar, no solo el sketch. No se desactiva la validación TLS.

## Diagnóstico

- Autenticación HTTP 400: verifica correo, contraseña y que la cuenta esté habilitada.
- Escritura HTTP 401/403: verifica OWNER_UID, DEVICE_ID y que ejecutaste el aprovisionamiento; reinicia la ESP32 después de modificar claims.
- Error HTTP negativo: revisa WiFi, conexión a Internet, hora NTP y certificados.
- Aire desconectado: necesita una lectura reciente, dentro de 90 segundos.
- Gráfico vacío: revisa el resultado `diario OK` y el mes seleccionado.

Contrato: [Firebase Auth REST](https://firebase.google.com/docs/reference/rest/auth), [escrituras RTDB](https://firebase.google.com/docs/database/rest/save-data).
