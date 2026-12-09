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

## Dos circuitos, un mismo sistema

El proyecto está dividido en **dos circuitos físicos separados**. Cada uno tiene su propia función y se comunica por WiFi con Firebase; no necesita una conexión cableada con la otra placa.

### Circuito 1 · Control infrarrojo

Un **ESP8266** se coloca cerca del aire acondicionado. Su receptor aprende las señales del mando y su emisor envía las órdenes de encendido, temperatura, modos y horarios. Este circuito controla el aire; no mide su consumo eléctrico.

La fotografía muestra el módulo ESP8266 utilizado para el control IR durante el montaje:

<img src="docs/images/esp8266-ir.jpeg" alt="Módulo ESP8266 con emisor y receptor infrarrojos utilizado para el circuito de control del aire" width="420">

Consulta el [enlace y mapeo infrarrojo](docs/INFRARED.md) y las [variantes de firmware](firmware/README.md).

### Circuito 2 · Medición del consumo

Un **ESP32**, junto con los sensores **SCT-013** y **ZMPT101B**, mide corriente y tensión en la alimentación del aire y publica las lecturas de potencia y energía para mostrarlas en Aircontrol Pro.

La explicación detallada de esta etapa está en el proyecto **[ESPower — monitoreo energético](https://github.com/lanuzadev/espower)**. Allí se documentan el circuito, el acondicionamiento de los sensores, la calibración, el cálculo de tensión y corriente RMS, la potencia y la acumulación del consumo en kWh:

- [Circuito, sensores y calibración](https://github.com/lanuzadev/espower/blob/main/docs/CIRCUITO.md).
- [Medición y fórmulas del firmware](https://github.com/lanuzadev/espower/blob/main/docs/FIRMWARE.md#medición-y-fórmulas).

ESPower es la referencia de medición; sus rutas de Firebase, pines y valores de calibración deben adaptarse al montaje y al [contrato de datos de Aircontrol Pro](docs/DATABASE.md). Los dos repositorios no utilizan el mismo esquema de datos.

### Diagrama de bloques

Este diagrama muestra la distribución del sistema, no el cableado eléctrico de red.

```mermaid
flowchart LR
  UI["Aircontrol Pro · PWA / Android"] <--> DB[("Firebase · Realtime Database")]
  subgraph CT1["Circuito 1 · Control IR"]
    IR["ESP8266"] --> REMOTE["Emisor y receptor IR"]
  end
  subgraph CT2["Circuito 2 · Consumo · ESPower"]
    SENSORS["SCT-013 + ZMPT101B"] --> METER["ESP32"]
  end
  DB <-->|"Órdenes y confirmaciones · WiFi"| IR
  METER -->|"Lecturas y kWh · WiFi"| DB
  REMOTE -->|"Señal infrarroja"| AC["Aire acondicionado"]
  AC -.->|"Medición de su alimentación"| SENSORS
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
- [ESPower: circuito y cálculo detallado del consumo](https://github.com/lanuzadev/espower)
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
