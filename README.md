# Aircontrol Pro

Control y monitoreo energético de aires acondicionados desde una **PWA mobile first**, con medición independiente en ESP32 y un controlador infrarrojo ESP8266 cerca de cada aire.

React · TypeScript · Vite · Firebase Authentication · Realtime Database · ESP32 · ESP8266

La app reúne el mando del aire, las lecturas eléctricas y el historial de consumo en una misma interfaz. El control infrarrojo y la medición funcionan en circuitos separados: un ESP8266 junto al aire y un ESP32 en la etapa de medición.

## Contenido

- [Control del aire](#control-del-aire)
- [Lecturas eléctricas y costo](#lecturas-eléctricas-y-costo)
- [Métricas e histórico](#métricas-e-histórico)
- [Equipos y enlace del controlador](#equipos-y-enlace-del-controlador)
- [Mapeo del mando infrarrojo](#mapeo-del-mando-infrarrojo)
- [Horarios por aire](#horarios-por-aire)
- [Ajustes, cuenta y notificaciones](#ajustes-cuenta-y-notificaciones)
- [Los dos circuitos y su diagrama](#dos-circuitos-un-mismo-sistema)
- [Instalación y configuración](#empezar-en-local)
- [Documentación técnica](#documentación)

## Control del aire

La pestaña **Control** muestra el aire seleccionado, su ubicación y su estado de conexión. El botón de encendido está en la parte superior derecha; el anillo central contiene la consigna y los botones de aumentar y disminuir temperatura.

<img src="docs/images/control.png" alt="Pantalla Control: encendido superior, termostato circular, modos y velocidad del ventilador" width="400">

Desde esta pantalla puedes cambiar:

- **Encendido y temperatura:** envían las señales guardadas para ese aire.
- **Modo:** frío, seco, ventilación o automático, según los mapeos disponibles.
- **Ventilador y oscilación:** selección de velocidad y función swing.

Los botones de temperatura permanecen superpuestos al anillo. Su apariencia indica si existe un controlador enlazado; para ejecutar una orden también hacen falta conexión reciente y la señal correspondiente. La temperatura del centro es la **consigna solicitada**. Temperatura ambiente y humedad requieren sensores adicionales.

Cada acción crea una orden con vencimiento. Cuando el ESP8266 confirma la emisión, la app actualiza su resultado. El mando original sigue siendo independiente: el aire no devuelve una confirmación física por este enlace IR.

## Lecturas eléctricas y costo

Debajo del control aparecen las mediciones del ESP32 y la hora de la última lectura. Esta vista permite relacionar el estado del aire con su demanda eléctrica y revisar las órdenes enviadas.

<img src="docs/images/control2.png" alt="Lecturas de potencia, voltaje, corriente y energía, consumo de hoy, costo mensual y órdenes confirmadas" width="400">

| Dato | Qué representa |
|---|---|
| Potencia, W | Demanda eléctrica de la última medición válida |
| Voltaje, V | Tensión medida en la alimentación |
| Corriente, A | Corriente medida por el sensor SCT-013 |
| Acumulado, kWh | Energía acumulada que publica el medidor |
| Consumo de hoy | Resumen de los registros diarios disponibles |
| Costo del mes | Estimación con la tarifa configurada en la cuenta |
| Órdenes recientes | Resultado de las acciones enviadas al circuito de control |

La tarifa y el presupuesto se cambian en **Ajustes**. El costo es orientativo y no incluye por sí mismo los cargos adicionales de una factura. Una lectura antigua no debe interpretarse como una medición en vivo.

Para conocer cómo se obtienen las magnitudes y se acumulan los kWh, consulta **[ESPower](https://github.com/lanuzadev/espower)**, donde se explica el circuito de consumo, sus sensores, el cálculo y la calibración. [Más sobre las lecturas](docs/METRICS.md).

## Métricas e histórico

La pestaña **Métricas** reúne la evolución del consumo, las horas de funcionamiento y la comparación entre períodos. Puedes seleccionar un aire o consultar el conjunto de equipos.

<img src="docs/images/metrics.png" alt="Vista Métricas: presupuesto, filtros Día/Semana/Mes, consumo u horas encendido y gráfico mensual interactivo" width="400">

1. Elige **Día**, **Semana** o **Mes**.
2. Selecciona el aire que quieres consultar, o **Todos los aires**.
3. Alterna **Consumo** y **Horas encendido**.
4. Selecciona una barra para consultar el período, su energía y el costo estimado.
5. Usa el selector de año y la comparación con el período anterior para revisar la evolución del uso.

El presupuesto muestra la proporción utilizada respecto a tu meta mensual. La exportación **CSV** permite guardar el historial disponible para revisarlo fuera de la app.

Las horas de funcionamiento dependen del campo `onSeconds` publicado por el medidor. Si un registro antiguo no incluye esa duración, la app no la calcula a partir de los kWh. Consulta la [guía de métricas](docs/METRICS.md) y el [contrato de datos](docs/DATABASE.md).

## Equipos y enlace del controlador

Cada aire tiene sus propios datos, mapeos y horarios. En **Equipos → Configuración** encontrarás los apartados **Horarios**, **Mapeo del control** y **Equipo**.

Para dar de alta un aire y asociarle el ESP8266:

1. Pulsa **Vincular aire**, completa nombre, ubicación y datos del equipo, y guarda.
2. Abre su configuración y entra en **Equipo**.
3. Pulsa **Generar código de enlace**. El código tiene seis dígitos y dura diez minutos.
4. Conecta el teléfono al portal de configuración del ESP8266 e introduce el WiFi y ese código, incluidos los ceros iniciales.
5. Espera a que el circuito muestre su UID y a que aparezca la solicitud en la app.
6. Compara el UID completo y pulsa **Confirmar enlace**. Después puedes configurar sus señales.

El código permite solicitar el enlace; la aprobación del propietario es la que asigna el controlador al aire. Para mover el circuito a otro equipo, desvincúlalo y repite el proceso. La identidad del medidor ESP32 se configura por separado. [Guía de enlace](docs/INFRARED.md).

## Mapeo del mando infrarrojo

Cada botón conserva la señal del mando correspondiente a ese aire. El listado distingue los botones **Mapeados** de los que están **Sin configurar** y permite añadir funciones propias con nombre e icono.

<img src="docs/images/mapper.webp" alt="Mapeo del mando con botones de encendido, apagado, temperatura, modos, ventilador y oscilación" width="400">

Para aprender una señal:

1. Selecciona el botón que quieres configurar.
2. Pulsa **Aprender botón** y espera a que el circuito entre en aprendizaje.
3. Apunta el mando original al receptor IR y pulsa la tecla una vez, sin mantenerla.
4. Espera a que el controlador capture, suba la señal y confirme la orden. Si falla o vence, la app muestra el resultado.
5. Prueba el botón con el emisor orientado hacia el aire antes de usarlo en un horario.

El monitor serial a **115200 baudios** permite consultar el protocolo detectado, el valor HEX o estado del mando y los tiempos **RAW en microsegundos**. La captura necesita un receptor: el LED emisor no puede aprender señales por sí solo.

También puedes ingresar códigos manualmente, volver a aprender un botón, eliminar su señal o añadir y eliminar botones personalizados. Para los mandos que transmiten un **estado completo**, utiliza esa sección del mapeo y guarda las combinaciones de temperatura, modo, velocidad y oscilación que necesites. Aprender una tecla de temperatura puede guardar una consigna concreta, no un incremento universal.

[Funcionamiento del aprendizaje y límites IR](docs/INFRARED.md).

## Horarios por aire

Los horarios están dentro de la configuración de cada equipo. La app permite definir qué días y a qué hora se enviará un estado de climatización.

<img src="docs/images/devices.png" alt="Configuración de un horario: nombre, aire, hora, días de semana, encendido, temperatura, modo y ventilador" width="400">

Para crear uno:

1. Abre **Equipos → Configuración del aire → Horarios** y pulsa **Añadir**.
2. Asigna un nombre, por ejemplo, descanso nocturno.
3. Elige la hora local de Nicaragua y los días de la semana.
4. Configura encendido o apagado, temperatura, modo, velocidad y oscilación.
5. Guarda el horario. La señal de ese estado debe estar mapeada previamente.
6. Deja que el ESP8266 sincronice el horario y prueba su ejecución.

El **ESP8266 ejecuta el horario aunque la app esté cerrada**. Debe permanecer alimentado y tener hora válida. Tras reiniciar necesita NTP; si pierde WiFi con hora ya sincronizada, puede usar los horarios y señales guardados localmente. Los cambios hechos mientras está desconectado se aplican al volver a sincronizar. No recupera horarios de minutos pasados.

Puedes activar, desactivar o eliminar horarios desde el mismo apartado. [Condiciones de ejecución](docs/SCHEDULES.md).

## Ajustes, cuenta y notificaciones

En **Ajustes** puedes configurar la tarifa por kWh, el presupuesto mensual, el umbral de potencia y las preferencias de alertas. El menú del icono de usuario permite cambiar entre modo claro y oscuro y **cerrar sesión**.

El borrado tiene dos alcances distintos:

- **Eliminar historial y mediciones:** conserva los aires, los mapeos, los horarios y la configuración.
- **Eliminar un aire:** elimina también su historial, mapeos, órdenes y horarios y desvincula su controlador.

Estas eliminaciones requieren confirmar la contraseña de Firebase. No eliminan la cuenta de Authentication.

La PWA puede instalarse desde el navegador y consultar la información cacheada sin conexión, pero enviar órdenes y guardar cambios requiere conectividad. El contenedor Android añade notificaciones externas mediante revisiones periódicas; el ahorro de batería puede retrasarlas. No equivalen a notificaciones push inmediatas. [Instalación y avisos Android](docs/ANDROID.md).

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

- [Guía de operación y resolución de problemas](docs/OPERACION.md)
- [Índice de documentación](docs/README.md)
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

Las capturas muestran la interfaz con su nombre anterior, **ESPower**. La distribución actual se llama **Aircontrol Pro**; los identificadores internos se mantienen para conservar la compatibilidad. Las cinco capturas de la app y la fotografía del ESP8266 están distribuidas en sus secciones correspondientes.
