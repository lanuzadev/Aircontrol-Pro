# Métricas y lecturas

## Circuito de consumo y proyecto ESPower

Aircontrol Pro integra dos circuitos separados: el ESP8266 controla el aire por IR y el ESP32 mide su consumo con SCT-013 y ZMPT101B. Esta página describe cómo consultar los resultados en la app.

Para comprender cómo se obtienen las mediciones, consulta **[ESPower](https://github.com/lanuzadev/espower)**. Ese proyecto explica en detalle el [circuito, los sensores y la calibración](https://github.com/lanuzadev/espower/blob/main/docs/CIRCUITO.md), así como las [fórmulas de RMS, potencia y energía acumulada en kWh](https://github.com/lanuzadev/espower/blob/main/docs/FIRMWARE.md#medición-y-fórmulas).

ESPower y Aircontrol Pro tienen contratos de Firebase distintos. Para integrar la etapa de medición en esta app, usa las [rutas y campos de Aircontrol Pro](DATABASE.md) y ajusta el firmware al pinout y a la calibración reales del montaje.

## Comparar consumo y horas de uso

Selecciona día, semana o mes y filtra por aire o por todos los equipos. La vista permite alternar energía consumida y horas encendido. Los costos son estimados a partir de la tarifa configurable, no una factura de la compañía eléctrica.

<img src="images/metrics.png" alt="Métricas mensuales, comparación entre períodos y barras de consumo" width="360">

El firmware mantiene registros diarios con `energyKwh` y `onSeconds`. La interfaz agrupa esos registros para cada período. Si un registro antiguo no tiene duración, no se inventan horas a partir de kWh. La zona horaria usada para el día de medición es America/Managua.

## Última medición y resumen económico

La pantalla de control muestra potencia (W), tensión (V), corriente (A), energía acumulada (kWh), costo estimado y órdenes recientes.

<img src="images/control2.png" alt="Lecturas eléctricas, consumo diario, costo estimado y confirmaciones de órdenes" width="360">

Temperatura y humedad requieren sensores ambientales; SCT-013 y ZMPT101B no producen esas medidas. El estado enviado por IR es una consigna, no una medida del ambiente. La exactitud eléctrica depende del acondicionamiento y la calibración del hardware. No utilizar para facturación sin verificación con instrumentos de referencia.
