# Seguridad y configuración privada

## Qué no se publica

No se incluyen contraseñas WiFi o Firebase, API keys reales, tokens, cuentas de servicio, UID de propietarios reales, listas de usuarios del despliegue, exports de datos, claves de firma Android ni configuraciones de equipos. Las capturas proporcionadas muestran la interfaz y datos visibles de ejemplo; no contienen credenciales.

Configura tus valores solo en archivos ignorados: `.env.local`, `.env.emulator`, `.firebaserc`, `firebase-users.json`, `firmware/**/config.h`, `android/app-config.properties` y `android/keystore.properties`. Las reglas generadas también se ignoran para no incorporar usuarios reales al historial. Los ejemplos contienen campos vacíos o identidades ficticias.

## Seguridad de operación

- Auth y reglas son la autorización efectiva. La configuración Firebase del navegador no debe contener secretos Admin.
- Usa una cuenta propia por circuito; no reutilices la contraseña del propietario.
- Confirma el UID completo al enlazar un controlador. El código de seis dígitos no entrega acceso por sí solo.
- Mantén los portales/AP y OTA abiertos en una red de confianza. Estas variantes no son un cargador autenticado para redes hostiles; quien tenga acceso al portal podría reconfigurar o cargar firmware.
- El filesystem del circuito contiene su identidad. No compartas volcados de flash, firmware compilado con valores reales ni copias de LittleFS/NVS.
- HTTPS valida certificados; los root_ca.h contienen autoridades públicas y no claves privadas.
- Las órdenes necesitan conexión y caducan. Las confirmaciones representan emisión IR, no recepción del aire.

Si detectas una credencial expuesta, revócala o rótala primero y elimina el material del historial público; borrarla en un commit posterior no la vuelve secreta. Reporta fallos sin adjuntar contraseñas o tokens en issues públicos.
