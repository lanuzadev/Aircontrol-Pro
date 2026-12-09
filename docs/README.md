# Documentación de Aircontrol Pro

El [README principal](../README.md) recorre todas las pantallas con sus capturas y presenta los dos circuitos del sistema. Estas guías desarrollan la instalación, el funcionamiento y el mantenimiento.

## Primer uso

| Quiero… | Guía |
|---|---|
| Entender la app y ver sus pantallas | [Recorrido ilustrado](../README.md#control-del-aire) |
| Instalar la web y configurar Firebase | [Instalación y despliegue](SETUP.md) |
| Dar de alta un aire y operar el sistema | [Operación y resolución de problemas](OPERACION.md) |
| Enlazar el ESP8266 y aprender el mando | [Control infrarrojo](INFRARED.md) |
| Programar encendido y apagado | [Horarios](SCHEDULES.md) |
| Consultar energía, costo y horas de uso | [Métricas](METRICS.md) |

## Montaje e integración

| Tema | Referencia |
|---|---|
| Separación del circuito IR y el de consumo | [Dos circuitos y diagrama](../README.md#dos-circuitos-un-mismo-sistema) |
| Placas, pines, bibliotecas y variantes | [Firmware](../firmware/README.md) |
| Sensores, acondicionamiento, calibración y cálculo de kWh | [Proyecto ESPower](https://github.com/lanuzadev/espower) |
| Rutas, campos e identidades del hardware | [Contrato Realtime Database](DATABASE.md) |
| APK, configuración local y avisos periódicos | [Android](ANDROID.md) |
| Credenciales, permisos y portales de configuración | [Seguridad](../SECURITY.md) |
| Comprobaciones y límites de las pruebas | [Verificación](TESTING.md) |

## Dónde aparece cada imagen

Las imágenes se muestran junto a la función que explican; no forman una galería separada.

| Imagen | Apartado del README |
|---|---|
| `control.png` | [Control del aire](../README.md#control-del-aire) |
| `control2.png` | [Lecturas eléctricas y costo](../README.md#lecturas-eléctricas-y-costo) |
| `metrics.png` | [Métricas e histórico](../README.md#métricas-e-histórico) |
| `mapper.webp` | [Mapeo del mando](../README.md#mapeo-del-mando-infrarrojo) |
| `devices.png` | [Horarios por aire](../README.md#horarios-por-aire) |
| `esp8266-ir.jpeg` | [Circuito de control IR](../README.md#circuito-1--control-infrarrojo) |

Las pantallas conservan la marca anterior ESPower. No representan una diferencia entre los dos circuitos ni sustituyen la documentación del firmware de cada placa.
