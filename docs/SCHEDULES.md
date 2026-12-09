# Horarios por equipo

Se gestionan en Equipos → Configuración del aire → Horarios. Cada horario indica nombre, días de semana, hora y estado completo de climatización.

<img src="images/devices.png" alt="Formulario de horario semanal para un aire acondicionado" width="360">

El ESP8266 descarga horarios y señales, los conserva en LittleFS y ejecuta la coincidencia del minuto local aunque la app esté cerrada. Antes de activarlos, guarda la señal correspondiente a esa combinación de encendido, temperatura, modo, ventilador y oscilación.

## Condiciones de ejecución

- El controlador debe estar alimentado y enlazado al aire correcto.
- Tras arrancar necesita sincronizar la hora por NTP; no tiene RTC de respaldo.
- Si pierde WiFi con hora válida, puede utilizar su último horario y señal guardados.
- Los cambios o borrados hechos sin conexión se conocen cuando vuelve a sincronizar.
- No ejecuta horarios de minutos pasados. El diario evita repetir automáticamente una operación incierta tras un corte.

Una confirmación IR significa emisión del comando, no respuesta física del aire. Prueba cada horario antes de depender de él.
