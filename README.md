# Aircontrol Pro

Control y monitoreo energético de aires acondicionados desde una **PWA mobile first**, con medición independiente en ESP32 y un controlador infrarrojo ESP8266 cerca de cada aire.

React · TypeScript · Vite · Firebase Authentication · Realtime Database · ESP32 · ESP8266

El código se publica sin configuración del despliegue, contraseñas, API keys, cuentas reales ni binarios programados. Las capturas documentan la interfaz existente, que originalmente utiliza la marca **ESPower**; esta distribución se llama **Aircontrol Pro** y conserva los identificadores internos para mantener compatibilidad.

## Control del aire

Consigna de temperatura, encendido, modo, ventilador y oscilación. Los botones se habilitan según el enlace y el estado del equipo. La confirmación indica que el controlador emitió IR; no demuestra que el aire lo recibió.

<img src="docs/images/control.png" alt="Control móvil del aire, termostato circular y lectura de sensores" width="360">

## Qué incluye

| Área | Funciones |
|---|---|
| Control | Consignas, órdenes con vencimiento y confirmación, estado de conexión |
| Energía | Potencia, tensión, corriente, kWh, tarifa, presupuesto e histórico |
| Métricas | Día, semana o mes; consumo y horas de funcionamiento; exportación CSV |
| Infrarrojo | Aprendizaje RAW, ingreso manual, botones e iconos personalizados |
| Horarios | Configuración por aire y ejecución en el ESP8266 con la app cerrada |
| Acceso | Usuarios administrados con Firebase Auth, datos aislados por propietario |
| PWA | Instalación, tema claro/oscuro y consulta de información cacheada |
| Android | WebView opcional y revisión periódica para alertas externas |

No hay Cloud Functions ni Firestore en la arquitectura activa. No se necesita un servidor adicional para el control habitual; los horarios los ejecuta el hardware.

## Arquitectura

```mermaid
flowchart LR
  UI[Web PWA / Android] --> AUTH[Firebase Authentication]
  UI <--> DB[(Realtime Database)]
  M[ESP32 · medición eléctrica] --> DB
  IR[ESP8266 · control IR] <--> DB
  IR --> AC[Aire acondicionado]
  HOST[Firebase Hosting] --> UI
```

## Empezar en local

Requiere Node.js 22 y npm. Para las pruebas de reglas, instala también Java 21 o superior.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Completa las variables de tu propio proyecto Firebase en `.env.local`. En PowerShell puedes usar `Copy-Item .env.example .env.local`. La configuración local está excluida de Git.

Para trabajar sin Firebase real, copia `.env.emulator.example` a `.env.emulator`, ejecuta `npm run emulators` y, en otra terminal, `npm run dev:emulator`. Los datos de demostración solo se muestran en desarrollo; producción no inserta equipos ni mediciones de ejemplo.

## Documentación

- [Instalación, Firebase y despliegue](docs/SETUP.md)
- [Métricas y lecturas eléctricas](docs/METRICS.md)
- [Mapeo infrarrojo y enlace de seis dígitos](docs/INFRARED.md)
- [Horarios por equipo](docs/SCHEDULES.md)
- [Estructura de Realtime Database](docs/DATABASE.md)
- [Firmware y variantes de placa](firmware/README.md)
- [Android y notificaciones externas](docs/ANDROID.md)
- [Seguridad y configuración privada](SECURITY.md)
- [Pruebas y límites de verificación](docs/TESTING.md)

## Estructura

```text
src/          Interfaz, dominio y acceso a Firebase
public/       Logo, iconos y recursos PWA
firmware/     Medición ESP32, control IR ESP8266 y portal OTA
android/      Contenedor nativo opcional, sin firma ni configuración privada
scripts/      Reglas, aprovisionamiento y verificaciones locales
tests/        Pruebas de dominio y reglas con identidades ficticias
docs/         Guías y capturas repartidas por funcionalidad
```

## Verificación

```bash
npm run check
npm run test:rules
npm run test:ir
```

GitHub Actions verifica la web, las reglas y el transporte IR con emuladores. Las pruebas no garantizan calibración eléctrica ni recepción física del aire. Consulta las condiciones de cada firmware antes de conectarlo.

## Alcance del repositorio

Incluye fuentes y recursos necesarios, no dependencias instaladas, compilaciones, APK, ZIP históricos, registros, bases exportadas, claves de firma o proyectos ajenos. Los headers de autoridades certificadoras son certificados públicos para verificar HTTPS; no son claves privadas.
