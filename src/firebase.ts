import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import {
  connectDatabaseEmulator,
  getDatabase,
  get,
  ref,
  push,
  set,
  update,
  remove,
  serverTimestamp,
  forceLongPolling,
  goOffline,
  goOnline,
} from "firebase/database";
import { mappingKey, type Climate } from "./domain";
const env = import.meta.env;
export const configured = !!(
  env.VITE_FIREBASE_API_KEY &&
  env.VITE_FIREBASE_AUTH_DOMAIN &&
  env.VITE_FIREBASE_PROJECT_ID &&
  env.VITE_FIREBASE_APP_ID &&
  env.VITE_FIREBASE_DATABASE_URL
);
const app = configured
  ? initializeApp({
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
      databaseURL: env.VITE_FIREBASE_DATABASE_URL,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    })
  : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getDatabase(app) : null;
export function reconnectDatabase(useHttp = false) {
  if (!db) return;
  if (useHttp) forceLongPolling();
  goOffline(db);
  goOnline(db);
}
if (app && env.DEV && env.VITE_USE_EMULATORS === "true") {
  connectAuthEmulator(auth!, "http://127.0.0.1:9099", {
    disableWarnings: true,
  });
  connectDatabaseEmulator(db!, "127.0.0.1", 9000);
}
let lastCommandAt = 0;
function validId(id: unknown): asserts id is string {
  if (typeof id !== "string" || !/^[\w-]{1,120}$/.test(id))
    throw new Error("Identificador inválido.");
}
function validClimate(c: Climate) {
  if (
    !c ||
    typeof c.power !== "boolean" ||
    !Number.isInteger(c.temperature) ||
    c.temperature < 16 ||
    c.temperature > 30 ||
    !["cool", "dry", "fan", "auto"].includes(c.mode) ||
    !["auto", "low", "medium", "high"].includes(c.fan) ||
    typeof c.swing !== "boolean"
  )
    throw new Error("Ajustes del aire inválidos.");
}
export async function mutate(action: string, payload: unknown) {
  if (!db || !auth?.currentUser)
    throw new Error("Inicia sesión para continuar.");
  if (!navigator.onLine)
    throw new Error("Necesitas conexión para guardar o enviar órdenes.");
  const base = `users/${auth.currentUser.uid}`,
    p = payload as Record<string, any>;
  const owned = async (id: string) => {
    validId(id);
    const d = await get(ref(db!, `${base}/devices/${id}`));
    if (!d.exists()) throw new Error("El equipo no existe.");
    return d.val();
  };
  switch (action) {
    case "preferences":
      await set(ref(db, `${base}/settings/preferences`), p);
      return { ok: true };
    case "device": {
      const { id, createdAt, ...fields } = p;
      fields.name = String(fields.name || "").trim();
      fields.room = String(fields.room || "").trim();
      fields.brand = String(fields.brand || "").trim();
      fields.model = String(fields.model || "").trim();
      if (!fields.name || !fields.room || !fields.brand)
        throw new Error(
          "Completa el nombre, la ubicación y la marca del aire.",
        );
      const target = id || push(ref(db, `${base}/devices`)).key!;
      validId(target);
      fields.hardwareId =
        String(fields.hardwareId || "").trim() || `ESP_${target}`;
      const all = (await get(ref(db, `${base}/devices`))).val() || {};
      if (!id && Object.keys(all).length >= 100)
        throw new Error("Límite de 100 equipos.");
      if (
        Object.entries(all).some(
          ([key, d]) =>
            key !== id && (d as any).hardwareId === fields.hardwareId,
        )
      )
        throw new Error("Ya tienes ese identificador.");
      const existing = id ? await owned(id) : null;
      await set(ref(db, `${base}/devices/${target}`), {
        ...fields,
        ...(existing?.mappings ? { mappings: existing.mappings } : {}),
        ...(existing?.controllerUid
          ? { controllerUid: existing.controllerUid }
          : {}),
        ...(existing?.controllerCode
          ? { controllerCode: existing.controllerCode }
          : {}),
        createdAt: existing?.createdAt || serverTimestamp(),
      });
      return { id: target };
    }
    case "clearHistory":
    case "deleteDevice": {
      const user = auth.currentUser;
      if (!user.email)
        throw new Error("Esta cuenta no permite confirmar contraseña.");
      await reauthenticateWithCredential(
        user,
        EmailAuthProvider.credential(user.email, String(p.password || "")),
      );
      await user.getIdToken(true);
      const changes: Record<string, null> = {};
      if (action === "clearHistory") {
        changes[`${base}/telemetry`] = null;
        changes[`${base}/daily`] = null;
      } else {
        const removedDevice = await owned(p.deviceId);
        if (removedDevice.controllerCode)
          changes[
            `${/^\d{6}$/.test(removedDevice.controllerCode) ? "controllerPairings" : "controllerLinks"}/${removedDevice.controllerCode}`
          ] = null;
        if (
          removedDevice.controllerUid &&
          !removedDevice.controllerCode?.match(/^[a-f0-9]{64}$/)
        )
          changes[`controllerAssignments/${removedDevice.controllerUid}`] =
            null;
        for (const node of ["devices", "telemetry", "controllers"])
          changes[`${base}/${node}/${p.deviceId}`] = null;
        for (const node of [
          "daily",
          "schedules",
          "commands",
          "notifications",
        ]) {
          const rows = (await get(ref(db, `${base}/${node}`))).val() || {};
          for (const [key, value] of Object.entries(rows))
            if ((value as any).deviceId === p.deviceId)
              changes[`${base}/${node}/${key}`] = null;
        }
      }
      await update(ref(db), changes);
      return { ok: true };
    }
    case "unlinkController":
      const linkedDevice = await owned(p.deviceId);
      await update(ref(db), {
        ...(linkedDevice.controllerCode
          ? {
              [`${/^\d{6}$/.test(linkedDevice.controllerCode) ? "controllerPairings" : "controllerLinks"}/${linkedDevice.controllerCode}`]:
                null,
            }
          : {}),
        ...(linkedDevice.controllerUid &&
        !linkedDevice.controllerCode?.match(/^[a-f0-9]{64}$/)
          ? { [`controllerAssignments/${linkedDevice.controllerUid}`]: null }
          : {}),
        [`${base}/devices/${p.deviceId}/controllerUid`]: null,
        [`${base}/devices/${p.deviceId}/controllerCode`]: null,
        [`${base}/controllers/${p.deviceId}`]: null,
      });
      return { ok: true };
    case "mapping": {
      await owned(p.deviceId);
      validId(p.id);
      const { deviceId, ...mapping } = p;
      await set(
        ref(db, `${base}/devices/${deviceId}/mappings/${p.id}`),
        mapping,
      );
      return { ok: true };
    }
    case "deleteMapping":
      await owned(p.deviceId);
      validId(p.id);
      await remove(ref(db, `${base}/devices/${p.deviceId}/mappings/${p.id}`));
      return { ok: true };
    case "schedule": {
      await owned(p.deviceId);
      validClimate(p.climate);
      if (
        p.enabled &&
        !(
          await get(
            ref(
              db,
              `${base}/devices/${p.deviceId}/mappings/${mappingKey(p.climate)}`,
            ),
          )
        ).exists()
      )
        throw new Error(
          "Guarda la combinación IR del horario antes de activarlo.",
        );
      const all = await get(ref(db, `${base}/schedules`));
      if (all.size >= 100) throw new Error("Límite de 100 horarios.");
      const target = push(ref(db, `${base}/schedules`));
      await set(target, { ...p, createdAt: serverTimestamp() });
      return { id: target.key };
    }
    case "toggleSchedule": {
      validId(p.id);
      const target = ref(db, `${base}/schedules/${p.id}`),
        s = (await get(target)).val();
      if (!s) throw new Error("El horario no existe.");
      if (
        p.enabled &&
        !(
          await get(
            ref(
              db,
              `${base}/devices/${s.deviceId}/mappings/${mappingKey(s.climate)}`,
            ),
          )
        ).exists()
      )
        throw new Error("Falta el código IR para este horario.");
      await update(target, { enabled: p.enabled });
      return { ok: true };
    }
    case "deleteSchedule":
      validId(p.id);
      await remove(ref(db, `${base}/schedules/${p.id}`));
      return { ok: true };
    case "command": {
      const deviceInfo = await owned(p.deviceId);
      validId(p.mappingId);
      if (p.climate) validClimate(p.climate);
      const [statusSnapshot, mappingSnapshot] = await Promise.all([
        get(
          ref(
            db,
            `${base}/${deviceInfo.controllerUid ? "controllers" : "telemetry"}/${p.deviceId}`,
          ),
        ),
        p.kind === "learn"
          ? Promise.resolve(null)
          : get(ref(db, `${base}/devices/${p.deviceId}/mappings/${p.mappingId}`)),
      ]);
      const t = statusSnapshot.val();
      if (!t || Date.now() - t.receivedAt > 90000)
        throw new Error("El circuito de control no está conectado.");
      const mapping = mappingSnapshot?.val();
      if (p.kind !== "learn" && !mapping)
        throw new Error("Mapea este botón antes de usarlo.");
      if (Date.now() - lastCommandAt < 2000)
        throw new Error("Espera dos segundos entre órdenes.");
      const target = push(ref(db, `${base}/commands`));
      await set(target, {
        ...p,
        ...(p.kind === "button" ? { label: mapping.label } : {}),
        status: "pending",
        createdAt: serverTimestamp(),
        expiresAt: Date.now() + (p.kind === "learn" ? 120000 : 60000),
      });
      lastCommandAt = Date.now();
      return { id: target.key };
    }
    case "readNotices": {
      const items = (await get(ref(db, `${base}/notifications`))).val() || {};
      const changes: Record<string, boolean> = {};
      Object.keys(items)
        .filter((id) => !items[id].read)
        .forEach((id) => {
          changes[`${base}/notifications/${id}/read`] = true;
        });
      if (Object.keys(changes).length) await update(ref(db), changes);
      return { ok: true };
    }
    default:
      throw new Error("Acción desconocida.");
  }
}
export async function clearPrivateCache() {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key?.startsWith("espower-cache-")) localStorage.removeItem(key);
  }
}
