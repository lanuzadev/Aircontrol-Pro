# Operación y resolución de problemas

## Qué necesita cada función

| Función | Requisitos |
|---|---|
| Entrar a la app | Cuenta creada en Firebase Authentication y UID habilitado en las reglas |
| Consultar mediciones recientes | ESP32 con identidad propia, claims correctos y sensores calibrados |
| Enviar una orden al aire | ESP8266 enlazado, conexión reciente y señal IR mapeada |
| Aprender una tecla | Receptor IR conectado, orden de aprendizaje vigente y mando original |
| Ejecutar un horario | ESP8266 alimentado, hora válida y estado IR previamente mapeado |
| Recibir avisos Android | APK configurada, permiso de notificaciones y ejecución en segundo plano permitida |

## 1. Preparar la cuenta y registrar el aire

El administrador crea la cuenta en Authentication y habilita su UID según la [guía de instalación](SETUP.md). No hay registro público desde la app.

Inicia sesión, abre Equipos y pulsa Vincular aire. Completa nombre, habitación, marca y los campos que correspondan al equipo. El registro crea el nodo del aire: no autentica por sí solo a ninguna placa.

El `deviceId` es la clave del nodo en `users/{ownerUid}/devices/{deviceId}`. No lo confundas con el nombre del aire ni con el campo `hardwareId`. El medidor ESP32 necesita su propia cuenta y los claims descritos en [Instalación](SETUP.md#credencial-del-medidor).

## 2. Enlazar el circuito IR

En la configuración del aire, entra en Equipo y genera un código de enlace. Introduce los seis dígitos en el portal del ESP8266. El circuito usa la red doméstica para autenticarse y solicitar la asignación.

El portal muestra el UID de la placa. Vuelve a la app, compara el UID completo de la solicitud y confirma únicamente tu circuito. Un código vencido debe sustituirse por uno nuevo. Si reemplazas un controlador, comprueba qué aire está seleccionado antes de aprobar el cambio.

La AP del portal no proporciona Internet al teléfono. Si el sistema pregunta si quieres conservar esa conexión, mantenla mientras configuras el circuito y vuelve al WiFi habitual para consultar la app.

## 3. Mapear y comprobar señales

Selecciona una función en Mapeo del control y pulsa Aprender botón. Espera la activación del aprendizaje antes de presionar el mando. Pulsa una vez y espera la confirmación.

El proceso pasa por recepción, escritura local, subida y confirmación. Una señal recibida no equivale todavía a una señal confirmada en la app. El monitor a 115200 baudios permite revisar protocolo, bits, HEX y RAW, y los errores de subida si los hay.

Prueba cada señal desde la app con el emisor orientado al aire. Comprueba físicamente el cambio de estado. En un mando de aire, la tecla puede transmitir temperatura, modo y ventilador completos; guarda las combinaciones necesarias para los horarios en la sección de estados completos.

Los botones propios permiten asignar nombre e icono. Eliminar una señal de un botón estándar lo deja sin configurar; eliminar un botón personalizado retira ese botón del listado. Revisa los horarios que dependan de una señal antes de borrarla.

## 4. Usar el control y revisar el consumo

En Control, selecciona el aire y comprueba su conexión. Usa el encendido, la consigna, el modo y el ventilador. Revisa Órdenes recientes para distinguir una orden pendiente de una confirmada o fallida.

Consulta la hora de la última telemetría. El ESP8266 publica presencia y estado IR; el ESP32 publica las magnitudes eléctricas. Un controlador enlazado no implica que el medidor ya esté instalado o calibrado.

En Métricas, selecciona equipo y período y alterna Consumo/Horas encendido. Ajusta tarifa y presupuesto desde Ajustes. La estimación de costo usa la tarifa actual y no incluye automáticamente todos los conceptos de una factura. La explicación del [cálculo de energía y la calibración se encuentra en ESPower](https://github.com/lanuzadev/espower/blob/main/docs/FIRMWARE.md#medición-y-fórmulas).

## 5. Configurar horarios

Abre la configuración del aire → Horarios. Define nombre, hora, días y estado completo. Guarda primero el mapeo correspondiente y permite que la placa sincronice ambos.

La hora se interpreta en Nicaragua. El ESP8266 puede ejecutarlo con la app cerrada; no necesita un teléfono actuando como servidor. Después de un arranque requiere sincronización NTP. Con hora válida puede usar su caché si pierde WiFi; no conocerá un cambio remoto hasta volver a conectar.

Para una primera prueba, programa un horario próximo, verifica su ejecución física y después configura el horario definitivo. No se recuperan automáticamente minutos ya pasados.

## 6. Cuenta, borrado y mantenimiento

Desde el icono de usuario puedes cambiar el tema y cerrar sesión. La información cacheada es para consulta: no permite enviar órdenes sin conexión.

Eliminar historial y mediciones borra telemetría y registros diarios; mantiene equipos, señales, horarios y preferencias. Eliminar un aire borra también sus mapeos, órdenes y horarios y revoca su controlador. Ambos flujos solicitan contraseña Firebase y no borran la cuenta de Authentication.

Para actualizar un firmware que conserva identidad en LittleFS, sigue el perfil de su README y utiliza Only Sketch cuando corresponda. No inicialices el almacenamiento para resolver un fallo de red: perderías la identidad guardada.

## Diagnóstico

| Síntoma | Qué comprobar |
|---|---|
| El aire aparece, pero no hay lecturas | Cuenta del ESP32, claims, `ownerUid`/`deviceId`, calibración y hora de la última publicación |
| No aparece la solicitud del ESP8266 | Código vigente, WiFi del circuito y que la solicitud haya llegado a Firebase; el UID por sí solo no confirma el envío |
| El control está enlazado, pero un botón no funciona | Mapeo específico, presencia reciente, orientación del emisor y prueba con el aire real |
| Se queda esperando una captura | Orden de aprendizaje recibida, pin del receptor según el sketch, captura válida y resultado de subida/confirmación |
| Hay RAW en el monitor, pero no aparece en la app | Distinguir captura local de subida confirmada; consultar diagnóstico HTTP y el estado de la orden |
| La captura excede la capacidad | Pulsar una vez sin mantener, revisar repeticiones y el límite indicado por la variante de firmware |
| HTTP 401/403 | Identidad autenticada, asignación vigente y permisos del equipo; no abrir las reglas para solucionarlo |
| HTTP -11 | Espera de lectura agotada; revisar red y diagnóstico de la operación que falla |
| Un horario no se ejecuta | Día/hora local, estado mapeado, sincronización y NTP tras reinicio |
| Faltan horas de uso en registros antiguos | Revisar si el medidor publicó `onSeconds`; no se deduce a partir de kWh |
| Los avisos Android llegan tarde | Permiso, ahorro de batería y restricciones de segundo plano; la revisión periódica no es push inmediato |
| Aparece WDT o un reinicio repetido | Conservar el registro completo y la versión exacta; comprobar alimentación y memoria sin desactivar el watchdog |

Consulta las [instrucciones de cada firmware](../firmware/README.md) para pines y bibliotecas. No compartas logs que incluyan tokens, contraseñas ni URLs autenticadas.
