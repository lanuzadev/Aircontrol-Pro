# Android y notificaciones externas

El contenedor WebView carga tu instalación HTTPS y consulta Firebase en segundo plano con WorkManager. Permite avisos de consumo, desconexión y horarios sin Cloud Functions. La revisión periódica es aproximadamente cada 15 minutos y Android puede retrasarla por batería o suspensión; no garantiza avisos inmediatos ni ejecución exacta de horarios. Los horarios del aire los ejecuta el ESP8266.

## Preparación

1. Abre `android/` en Android Studio, con SDK 35 y JDK 17 compatible con el plugin Gradle del proyecto.
2. Copia `app-config.example.properties` a `app-config.properties`. Completa webOrigin (origen HTTPS sin barra final), firebaseApiKey y firebaseDatabaseUrl para tu propio despliegue.
3. Configura la ruta SDK en `local.properties`, sin versionarla.
4. Compila con `gradlew.bat assembleDebug` en Windows o `./gradlew assembleDebug` en Linux/macOS.

Las constantes se generan en BuildConfig; no se publican valores de despliegue en el código. Las API keys incorporadas a una APK pueden extraerse: las reglas de datos siguen siendo necesarias. La sesión se guarda mediante Android Keystore y no se incluye en backups.

Para una versión release, genera tu propia clave de firma y usa `keystore.example.properties` como referencia para el archivo local `keystore.properties`. No se incluye ninguna firma del propietario. Conserva tu clave en privado para poder actualizar la misma instalación.
