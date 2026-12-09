// Ejecutar localmente con Firebase CLI autenticado. No requiere Functions ni Blaze.
const auth = require("firebase-tools/lib/auth");
const { findUser, setCustomClaim } = require("firebase-tools/lib/gcp/auth");
const fs = require("node:fs");
const [deviceUid, ownerUid, deviceId] = process.argv.slice(2);
if (
  ![deviceUid, ownerUid, deviceId].every(
    (v) => typeof v === "string" && /^[\w-]{1,120}$/.test(v),
  )
)
  throw new Error(
    "Uso: node scripts/provision-device.cjs UID_CUENTA_ESP32 UID_PROPIETARIO ID_AIRE",
  );
const { allowedUids } = JSON.parse(
  fs.readFileSync("firebase-users.json", "utf8"),
);
if (
  !allowedUids.includes(ownerUid) ||
  allowedUids.includes(deviceUid) ||
  deviceUid === ownerUid
)
  throw new Error(
    "Usa un propietario habilitado y una cuenta independiente para la ESP32.",
  );
const account = auth.getProjectDefaultAccount(process.cwd());
if (!account) throw new Error("Inicia sesión en Firebase CLI.");
auth.setActiveAccount({}, account);
(async () => {
  const { project, databaseURL } = require("./local-project.cjs");
  if (!databaseURL || !databaseURL.startsWith("https://")) throw new Error("Define FIREBASE_DATABASE_URL con tu URL RTDB.");
  const user = await findUser(project, undefined, undefined, deviceUid);
  if (user.disabled) throw new Error("Cuenta deshabilitada.");
  const { Client } = require("firebase-tools/lib/apiv2");
  const db = new Client({
    urlPrefix: databaseURL,
    auth: true,
  });
  const device = await db.get(`/users/${ownerUid}/devices/${deviceId}.json`);
  if (!device.body?.hardwareId)
    throw new Error("El aire no existe en la cuenta indicada.");
  await setCustomClaim(
    project,
    deviceUid,
    { ownerUid, deviceId },
    { merge: true },
  );
  console.log(
    "Cuenta de dispositivo aprovisionada. Reinicia la ESP32 para iniciar sesión y obtener los permisos.",
  );
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
