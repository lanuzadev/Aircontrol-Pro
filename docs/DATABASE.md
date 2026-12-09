# Contrato de Realtime Database

La URL se configura por instalación. Los tiempos `createdAt`, `receivedAt`, `expiresAt`, `pairedAt` y `acknowledgedAt` son milisegundos Unix; usa timestamps de servidor cuando las reglas lo exigen.

```text
users/{ownerUid}/
  devices/{deviceId}/           Datos del aire y controllerUid
    mappings/{mappingId}/       protocol, code, bits, frequencyKhz, label, icon
  telemetry/{deviceId}/         Última medición ESP32
  controllers/{deviceId}/       Presencia y última consigna del ESP8266
  daily/{deviceId}_YYYY-MM-DD/  energyKwh, onSeconds y fecha local
  schedules/{scheduleId}/      Horarios semanales por deviceId
  commands/{commandId}/        pending → acknowledged | failed | expired
  settings/preferences/        Tarifa, presupuesto y preferencias
  notifications/{id}/          Avisos del hardware
controllerPairings/{code}/
  ownerUid, deviceId, createdAt, expiresAt
  requests/{controllerUid}/    boardId y createdAt
controllerAssignments/{controllerUid}/
  ownerUid, deviceId, pairedAt
```

## Ejemplo de telemetría ficticia

```json
{
  "powerW": 780,
  "voltageV": 220,
  "currentA": 3.55,
  "energyKwh": 1.2,
  "receivedAt": { ".sv": "timestamp" }
}
```

Se escribe en `users/OWNER_UID/telemetry/DEVICE_ID.json` mediante REST HTTPS autenticado. Usa el ID del nodo del aire, no su etiqueta hardwareId. El firmware de medición usa claims ownerUid/deviceId; nunca un secreto global de base de datos.

El registro diario incluye `deviceId`, `date` (YYYY-MM-DD), `energyKwh` y `onSeconds` (0–86400). Se actualiza el acumulado del día, no se crea un registro por muestra.

## Órdenes

El navegador crea órdenes vigentes y no puede fingir su confirmación. El controlador consulta commands y schedules filtrando `orderBy="deviceId"&equalTo="ID_AIRE"`. Los estados finales solo admiten repetición del mismo estado, no volver a pending ni cambiar el resultado.

Cada propietario autorizado solo lee su propia rama. El ESP32 no escribe mapeos y el ESP8266 no escribe mediciones eléctricas. Eliminar o desvincular un aire revoca el acceso. El borrado de historial requiere contraseña Firebase y autenticación reciente; no elimina la cuenta de Authentication.
