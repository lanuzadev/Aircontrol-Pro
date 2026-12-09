import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  ref,
  set,
  get,
  serverTimestamp,
  update,
  query,
  orderByChild,
  equalTo,
  limitToLast,
} from "firebase/database";
const enabled = !!process.env.FIREBASE_DATABASE_EMULATOR_HOST,
  uid = "demo-owner-primary";
describe.skipIf(!enabled)("Realtime Database privada", () => {
  let env: RulesTestEnvironment;
  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: "demo-espower",
      database: { rules: readFileSync("database.rules.json", "utf8") },
    });
    await env.withSecurityRulesDisabled(async (c) => {
      await set(ref(c.database(), `users/${uid}/devices/aire`), {
        name: "Sala",
        room: "Sala",
        brand: "LG",
        model: "A",
        hardwareId: "ESP001",
        createdAt: Date.now(),
        mappings: {
          button_power_on: {
            id: "button_power_on",
            label: "Encender",
            protocol: "RAW",
            code: "9000,4500",
            bits: 0,
            frequencyKhz: 38,
          },
        },
      });
      await set(ref(c.database(), `users/${uid}/telemetry/aire`), {
        powerW: 10,
        voltageV: 220,
        currentA: 1,
        energyKwh: 1,
        climate: {
          power: false,
          temperature: 24,
          mode: "cool",
          fan: "auto",
          swing: false,
        },
        receivedAt: Date.now(),
      });
    });
  });
  afterAll(async () => env?.cleanup());
  const client = () =>
    env
      .authenticatedContext(uid, { firebase: { sign_in_provider: "password" } })
      .database();
  it("permite lectura propia y bloquea anónimos y otras cuentas", async () => {
    await assertSucceeds(get(ref(client(), `users/${uid}/devices`)));
    await assertFails(
      get(ref(env.unauthenticatedContext().database(), `users/${uid}`)),
    );
    await assertFails(
      get(
        ref(
          env
            .authenticatedContext("otro", {
              firebase: { sign_in_provider: "password" },
            })
            .database(),
          `users/${uid}`,
        ),
      ),
    );
  });
  it("permite registrar un aire con la nueva cuenta administrada", async () => {
    const newUid = "demo-owner-secondary";
    const db = env
      .authenticatedContext(newUid, {
        firebase: { sign_in_provider: "password" },
      })
      .database();
    await assertSucceeds(
      set(ref(db, `users/${newUid}/devices/nuevo`), {
        name: "Nuevo aire",
        room: "Sala",
        brand: "LG",
        model: "",
        hardwareId: "ESP-NEW",
        createdAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(get(ref(db, `users/${newUid}/devices/nuevo`)));
    await assertFails(get(ref(db, `users/${uid}/devices`)));
  });
  it("guarda equipos válidos y rechaza campos extra", async () => {
    const value = {
      name: "Oficina",
      room: "Oficina",
      brand: "LG",
      model: "B",
      hardwareId: "ESP002",
      createdAt: serverTimestamp(),
    };
    await assertSucceeds(
      set(ref(client(), `users/${uid}/devices/oficina`), value),
    );
    await assertFails(
      set(ref(client(), `users/${uid}/devices/falso`), {
        ...value,
        admin: true,
      }),
    );
  });
  it("impide falsificar telemetría y confirmar órdenes propias", async () => {
    await assertFails(
      set(ref(client(), `users/${uid}/telemetry/aire`), { powerW: 0 }),
    );
    const command = {
      deviceId: "aire",
      kind: "button",
      mappingId: "button_power_on",
      status: "pending",
      createdAt: serverTimestamp(),
      expiresAt: Date.now() + 60000,
    };
    await assertSucceeds(
      set(ref(client(), `users/${uid}/commands/test`), command),
    );
    await assertFails(
      update(ref(client(), `users/${uid}/commands/test`), {
        status: "acknowledged",
      }),
    );
    await assertFails(
      set(ref(client(), `users/${uid}/commands/fake`), {
        ...command,
        status: "acknowledged",
      }),
    );
  });
  it("bloquea tarifas inválidas", async () => {
    await assertFails(
      set(ref(client(), `users/${uid}/settings/preferences`), {
        rate: -1,
        budget: 1200,
        powerLimit: 3000,
        retentionMonths: 12,
        currency: "NIO",
        timezone: "America/Managua",
        alertsEnabled: true,
      }),
    );
  });
  it("permite duración diaria de la ESP32 y rechaza más de 24 horas", async () => {
    const hardware = env
      .authenticatedContext("esp32", { ownerUid: uid, deviceId: "aire" })
      .database();
    const value = {
      deviceId: "aire",
      date: "2026-10-12",
      energyKwh: 1,
      onSeconds: 3600,
    };
    await assertSucceeds(
      set(ref(hardware, `users/${uid}/daily/aire_2026-10-12`), value),
    );
    await assertFails(
      set(ref(hardware, `users/${uid}/daily/aire_2026-10-12`), {
        ...value,
        onSeconds: 86401,
      }),
    );
    await assertFails(set(ref(client(), `users/${uid}/daily/fake`), value));
  });
  it("enlace privado de un solo uso y separación del controlador", async () => {
    const code = "a".repeat(64),
      controllerUid = "controller-test";
    await env.withSecurityRulesDisabled(async (context) => {
      await update(ref(context.database(), `users/${uid}/devices/aire`), {
        controllerUid,
        controllerCode: code,
      });
      await set(ref(context.database(), `controllerLinks/${code}`), {
        ownerUid: uid,
        deviceId: "aire",
        deviceUid: controllerUid,
        refreshToken: "test-token",
        expiresAt: Date.now() + 600000,
        createdAt: Date.now(),
      });
    });
    const guest = env.unauthenticatedContext().database(),
      ir = env.authenticatedContext(controllerUid).database();
    const meter = env
      .authenticatedContext("meter-test", { ownerUid: uid, deviceId: "aire" })
      .database();
    await assertFails(get(ref(meter, `users/${uid}/devices/aire`)));
    await assertFails(get(ref(guest, "controllerLinks")));
    await assertSucceeds(get(ref(guest, `controllerLinks/${code}`)));
    await assertFails(
      set(ref(ir, `users/${uid}/controllers/aire`), {
        receivedAt: serverTimestamp(),
        climate: {
          power: true,
          temperature: 24,
          mode: "cool",
          fan: "auto",
          swing: false,
        },
      }),
    );
    await assertSucceeds(
      update(ref(ir, `controllerLinks/${code}`), {
        claimedAt: serverTimestamp(),
        refreshToken: null,
      }),
    );
    await assertFails(get(ref(guest, `controllerLinks/${code}`)));
    await assertFails(
      update(ref(ir, `controllerLinks/${code}`), {
        claimedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      set(ref(ir, `users/${uid}/controllers/aire`), {
        receivedAt: serverTimestamp(),
        climate: {
          power: true,
          temperature: 24,
          mode: "cool",
          fan: "auto",
          swing: false,
        },
      }),
    );
    await assertFails(get(ref(ir, `users/${uid}/devices`)));
    await assertFails(
      set(ref(ir, `users/${uid}/telemetry/aire`), { powerW: 100 }),
    );
    await env.withSecurityRulesDisabled(async (context) => {
      await update(ref(context.database(), `users/${uid}/devices/aire`), {
        controllerUid: null,
        controllerCode: null,
      });
    });
    await assertFails(get(ref(ir, `users/${uid}/devices/aire`)));
  });
  it("código de seis dígitos no revela credenciales y requiere aprobación del propietario", async () => {
    const ownerDb = client(),
      code = "012345",
      ir = env.authenticatedContext("ir-six").database(),
      outsider = env.authenticatedContext("outsider-six").database();
    const guest = env.unauthenticatedContext().database();
    const payload = {
      ownerUid: uid,
      deviceId: "aire",
      createdAt: serverTimestamp(),
      expiresAt: Date.now() + 600000,
    };
    await assertSucceeds(
      set(ref(ownerDb, `controllerPairings/${code}`), payload),
    );
    await assertFails(set(ref(ownerDb, `controllerPairings/${code}`), payload));
    await assertSucceeds(
      update(ref(ownerDb, `users/${uid}/devices/aire`), {
        controllerCode: code,
      }),
    );
    await assertFails(get(ref(guest, `controllerPairings/${code}`)));
    await assertFails(get(ref(ir, `controllerPairings/${code}`)));
    await assertFails(get(ref(ir, "controllerPairings")));
    const request = { boardId: "ESP8266-ABC123", createdAt: serverTimestamp() };
    await assertFails(
      set(ref(guest, `controllerPairings/${code}/requests/ir-six`), request),
    );
    await assertFails(
      set(ref(outsider, `controllerPairings/${code}/requests/ir-six`), request),
    );
    await assertFails(
      set(ref(ir, "controllerPairings/999999/requests/ir-six"), request),
    );
    await assertSucceeds(
      set(ref(ir, `controllerPairings/${code}/requests/ir-six`), request),
    );
    await assertFails(
      set(ref(ir, `controllerPairings/${code}/requests/ir-six`), request),
    );
    await assertFails(
      set(ref(ir, `users/${uid}/controllers/aire`), {
        receivedAt: serverTimestamp(),
      }),
    );
    const assignment = {
      ownerUid: uid,
      deviceId: "aire",
      pairedAt: serverTimestamp(),
    };
    await assertFails(set(ref(ir, "controllerAssignments/ir-six"), assignment));
    await assertFails(
      set(ref(ownerDb, "controllerAssignments/outsider-six"), assignment),
    );
    await assertSucceeds(
      update(ref(ownerDb), {
        "controllerAssignments/ir-six": assignment,
        [`users/${uid}/devices/aire/controllerUid`]: "ir-six",
        [`users/${uid}/devices/aire/controllerCode`]: null,
        [`controllerPairings/${code}`]: null,
      }),
    );
    await assertSucceeds(get(ref(ir, "controllerAssignments/ir-six")));
    await assertFails(get(ref(outsider, "controllerAssignments/ir-six")));
    await assertSucceeds(get(ref(ir, `users/${uid}/devices/aire`)));
    await assertSucceeds(
      set(ref(ir, `users/${uid}/controllers/aire`), {
        receivedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      set(ref(ownerDb, `users/${uid}/commands/learn-six`), {
        deviceId: "aire",
        kind: "learn",
        mappingId: "button_custom_ir",
        label: "Turbo",
        icon: "zap",
        status: "pending",
        createdAt: serverTimestamp(),
        expiresAt: Date.now() + 120000,
      }),
    );
    await assertSucceeds(
      get(
        query(
          ref(ir, `users/${uid}/commands`),
          orderByChild("deviceId"),
          equalTo("aire"),
          limitToLast(8),
        ),
      ),
    );
    await assertSucceeds(
      set(ref(ir, `users/${uid}/devices/aire/mappings/button_custom_ir`), {
        id: "button_custom_ir",
        label: "Turbo",
        icon: "zap",
        protocol: "RAW",
        code: "9000,4500,560,560,560,560,560,560",
        bits: 0,
        frequencyKhz: 38,
      }),
    );
    await assertSucceeds(
      update(ref(ir, `users/${uid}/commands/learn-six`), {
        status: "acknowledged",
        acknowledgedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      update(ref(ir, `users/${uid}/commands/learn-six`), {
        status: "acknowledged",
        acknowledgedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      update(ref(ir, `users/${uid}/commands/learn-six`), {
        status: "failed",
        acknowledgedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      update(ref(env.authenticatedContext("otro-controlador").database(), `users/${uid}/commands/learn-six`), {
        status: "acknowledged",
        acknowledgedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      set(ref(ownerDb, `users/${uid}/commands/learn-invalid-icon`), {
        deviceId: "aire",
        kind: "learn",
        mappingId: "button_custom_ir",
        label: "Turbo",
        icon: "<svg>",
        status: "pending",
        createdAt: serverTimestamp(),
        expiresAt: Date.now() + 120000,
      }),
    );
    await assertFails(
      set(ref(ir, `users/${uid}/telemetry/aire`), { powerW: 5 }),
    );
    await assertFails(
      set(ref(ir, `controllerPairings/${code}/requests/ir-six`), request),
    );
    await assertSucceeds(
      update(ref(ownerDb), {
        "controllerAssignments/ir-six": null,
        [`users/${uid}/devices/aire/controllerUid`]: null,
      }),
    );
    await assertFails(get(ref(ir, `users/${uid}/devices/aire`)));
    await assertFails(
      set(ref(ir, `users/${uid}/controllers/aire`), {
        receivedAt: serverTimestamp(),
      }),
    );
  });
  it("borra historial solo con sesión reciente y no concede escritura de mediciones", async () => {
    const recent = env
      .authenticatedContext(uid, {
        firebase: { sign_in_provider: "password" },
        auth_time: Math.floor(Date.now() / 1000),
      })
      .database();
    await assertFails(set(ref(client(), `users/${uid}/telemetry`), null));
    await assertFails(
      set(ref(recent, `users/${uid}/telemetry/aire`), { powerW: 123 }),
    );
    await assertSucceeds(
      update(ref(recent, `users/${uid}`), { telemetry: null, daily: null }),
    );
    expect(
      (await get(ref(client(), `users/${uid}/devices/aire`))).exists(),
    ).toBe(true);
  });
});
