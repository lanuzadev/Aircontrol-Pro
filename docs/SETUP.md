# Instalación y despliegue

## Web

1. Instala Node.js 22 y ejecuta `npm ci`.
2. Copia `.env.example` a `.env.local` y completa los datos de una app web de tu proyecto Firebase.
3. Habilita Authentication por correo/contraseña. Crea las cuentas de propietarios desde la consola; la app no ofrece registro público.
4. Crea Realtime Database en modo privado. Copia su URL exacta en `VITE_FIREBASE_DATABASE_URL`.
5. Ejecuta `npm run dev`. El build se genera con `npm run build` y se consulta con `npm run preview`.

Las variables VITE se incorporan al JavaScript que recibe el navegador. Nunca coloques en ellas claves Admin, contraseñas, tokens privados ni archivos de cuenta de servicio. La API key web identifica el proyecto y no reemplaza las reglas; por petición del propietario tampoco se distribuye en este repositorio.

## Usuarios y reglas

```bash
npx firebase login
npx firebase use --add
cp firebase-users.example.json firebase-users.json
```

Agrega a `allowedUids` los UID de propietarios creados en Authentication. Se validan antes de generar reglas; la lista real, `.firebaserc` y las reglas generadas están ignoradas. También puedes usar `npm run allow-user -- UID` con Firebase CLI autenticado: valida que la cuenta exista y esté habilitada.

Las pruebas usan exclusivamente `tests/fixtures/firebase-users.json`, con identidades ficticias. El despliegue vuelve a generar las reglas desde la lista local real y rechaza fixtures para no desplegar accidentalmente los usuarios de prueba.

## Publicación

```bash
npm run deploy
```

Este comando publica únicamente Hosting y reglas de Realtime Database. No crea datos de ejemplo, no despliega Functions y no habilita Blaze. Revisa el proyecto seleccionado antes de ejecutarlo. Para solo publicar la web: `npx firebase deploy --only hosting`.

Añade los dominios de tu app a los autorizados de Authentication. Ajusta las restricciones de tu API key desde Google Cloud según los clientes web y de hardware que utilices. La protección de datos depende de Authentication y las reglas, no de mantener secreta la URL del proyecto.

## Credencial del medidor

Crea una cuenta exclusiva de hardware para cada ESP32. No uses la contraseña del propietario. Define localmente `FIREBASE_DATABASE_URL` (URL RTDB exacta), selecciona el proyecto en Firebase CLI y ejecuta:

```bash
node scripts/provision-device.cjs UID_MEDIDOR UID_PROPIETARIO ID_AIRE
```

El script verifica el equipo y añade los claims `ownerUid` y `deviceId`. Necesita permisos administrativos locales; no se ejecuta en el navegador. El ESP8266 tiene su propio flujo de enlace y no utiliza esos claims de medición.
