# Pruebas y alcance

## Comprobaciones reproducibles

```bash
npm ci
npm run check
npm run test:rules
npm run test:ir
```

Check compila TypeScript, genera la PWA y ejecuta las pruebas de dominio y agregación de energía. Las pruebas RTDB verifican aislamiento de propietarios, validación de campos, separación medidor/controlador, enlace con aprobación, autenticación reciente para borrado y confirmación repetible del mismo resultado final. Las identidades de tests/fixtures son ficticias.

Test:ir utiliza Auth y Realtime Database emulados para subir RAW por bloques, recibir 204 y confirmar sin reescribir el mapeo. Necesita Java 21 y no requiere un proyecto Firebase real. Los scripts abortan si no se han configurado los emuladores.

Para pruebas manuales del frontend con emuladores, copia .env.emulator.example a .env.emulator y ejecuta npm run emulators y npm run dev:emulator en terminales diferentes.

## Límites

Una compilación no valida emisión ni recepción IR, estabilidad del WiFi, exactitud eléctrica o alimentación. Comprueba capturas repetidas, pérdida de WiFi, reinicio con confirmación pendiente, cambio de horario y revocación del enlace en cada placa. Revisa calibración con instrumentos de referencia. El contenedor Android requiere comprobar permisos de notificación y políticas de batería en el móvil real.

No se ejecutan simulaciones sobre la base del propietario al preparar este repositorio.
