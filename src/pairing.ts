import { get, ref, set, update, serverTimestamp } from "firebase/database";
import { auth, db } from "./firebase";
export type PairingRequest = { boardId: string; createdAt: number };
export async function createControllerLink(deviceId: string) {
  if (!auth?.currentUser || !db) throw new Error("Inicia sesión.");
  const uid = auth.currentUser.uid;
  const previous = await get(ref(db, `users/${uid}/devices/${deviceId}`));
  if (!previous.exists()) throw new Error("El aire ya no existe.");
  const expiresAt = Date.now() + 600000;
  for (let attempt = 0; attempt < 10; attempt++) {
    let random: number;
    do {
      random = crypto.getRandomValues(new Uint32Array(1))[0];
    } while (random >= 4294000000);
    const code = String(random % 1000000).padStart(6, "0");
    if (code === previous.val().controllerCode) continue;
    try {
      await set(ref(db, `controllerPairings/${code}`), {
        ownerUid: uid,
        deviceId,
        expiresAt,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      if (
        (error as { code?: string }).code
          ?.toLowerCase()
          .includes("permission_denied")
      )
        continue;
      throw error;
    }
    try {
      await update(ref(db), {
        ...(previous.val().controllerCode
          ? {
              [`${/^\d{6}$/.test(previous.val().controllerCode) ? "controllerPairings" : "controllerLinks"}/${previous.val().controllerCode}`]:
                null,
            }
          : {}),
        [`users/${uid}/devices/${deviceId}/controllerCode`]: code,
      });
      return { code, expiresAt };
    } catch (error) {
      await set(ref(db, `controllerPairings/${code}`), null).catch(() => {});
      throw error;
    }
  }
  throw new Error("No se pudo reservar un código. Intenta nuevamente.");
}
export async function approveController(
  device: { id: string; controllerUid?: string },
  code: string,
  requestUid: string,
) {
  if (!auth?.currentUser || !db) throw new Error("Inicia sesión.");
  const uid = auth.currentUser.uid;
  const link = (await get(ref(db, `controllerPairings/${code}`))).val();
  if (
    !link ||
    link.deviceId !== device.id ||
    link.ownerUid !== uid ||
    link.expiresAt <= Date.now() ||
    !link.requests?.[requestUid]
  )
    throw new Error("La solicitud expiró. Genera otro código.");
  await update(ref(db), {
    ...(device.controllerUid && device.controllerUid !== requestUid
      ? { [`controllerAssignments/${device.controllerUid}`]: null }
      : {}),
    [`controllerAssignments/${requestUid}`]: {
      ownerUid: uid,
      deviceId: device.id,
      pairedAt: serverTimestamp(),
    },
    [`users/${uid}/devices/${device.id}/controllerUid`]: requestUid,
    [`users/${uid}/controllers/${device.id}`]: null,
    [`controllerPairings/${code}`]: null,
    [`users/${uid}/devices/${device.id}/controllerCode`]: null,
  });
}
