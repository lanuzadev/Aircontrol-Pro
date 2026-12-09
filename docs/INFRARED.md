# Enlace y mapeo infrarrojo

## Circuito de control IR

El ESP8266 corresponde al **circuito de control infrarrojo**, ubicado cerca del aire. Aprende el mando con el receptor y reproduce las señales con el emisor. La [fotografía del módulo utilizado y el diagrama de los dos circuitos](../README.md#dos-circuitos-un-mismo-sistema) muestran su lugar dentro del sistema.

La medición de energía la realiza un **segundo circuito con ESP32**, independiente del controlador IR. Su funcionamiento eléctrico y los cálculos de consumo se explican en [ESPower](https://github.com/lanuzadev/espower).

## Vincular el ESP8266

1. En Equipos → Configuración → Equipo, genera un código de seis dígitos.
2. Conecta el teléfono a la AP de configuración del circuito y abre `http://192.168.4.1`.
3. Introduce WiFi y el código, conservando ceros iniciales.
4. Espera el UID del circuito en el portal. Vuelve a la app y compara el UID completo de la solicitud antes de confirmar.

El código caduca en diez minutos. Conocerlo permite solicitar un enlace, pero no controlarlo sin aprobación del propietario. No se guardan refresh tokens en el nodo de enlace.

## Capturar un botón

Selecciona un botón, pulsa Aprender y presiona una vez la tecla del mando apuntando al receptor. El emisor IR por sí solo no captura: se necesita un receptor demodulado compatible. Puedes añadir botones propios y elegir su icono.

<img src="images/mapper.webp" alt="Mapeo de botones de encendido, temperatura, modos y ventilador" width="360">

El firmware muestra protocolo, HEX y tiempos RAW completos a 115200 baudios. Captura, escritura local, subida y confirmación están separadas. La app observa la orden concreta y presenta su estado o el error del circuito. Las confirmaciones pendientes pueden reintentarse con el mismo resultado final sin volver a emitir IR.

Los controles de aire suelen enviar estados completos. Aprender Temperatura + puede capturar una consigna específica, no un incremento universal. Usa la sección de estados completos y mapea las combinaciones necesarias para tus horarios.

## Límites

Una señal guardada no prueba que el aire la reciba. Verifica frecuencia, orientación y potencia del LED, y prueba cada estado físicamente. Las variantes ESP8266 pueden usar portal y OTA abiertos: el equipo debe permanecer en una red de confianza. Consulta [seguridad](../SECURITY.md) y las instrucciones del [firmware](../firmware/README.md).
