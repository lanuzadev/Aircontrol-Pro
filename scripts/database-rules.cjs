// Reglas RTDB: usuarios administrados en Authentication, sin insertar listas ni datos en la base.
const fs = require("node:fs");
const { allowedUids } = JSON.parse(
  fs.readFileSync(process.env.AIRCONTROL_RULES_CONFIG || "firebase-users.json", "utf8"),
);
if (!Array.isArray(allowedUids) || allowedUids.some((uid) => !/^[\w-]+$/.test(uid)))
  throw new Error("Lista de usuarios inválida.");
const permitted = allowedUids.length ? allowedUids.map((uid) => `auth.uid == '${uid}'`).join(" || ") : "false";
const owner = `auth != null && auth.uid == $uid && (${permitted}) && auth.token.firebase.sign_in_provider == 'password'`;
const recent = "auth.token.auth_time * 1000 >= now - 300000";
const controller =
  "auth != null && root.child('users').child($uid).child('devices').child($deviceId).child('controllerUid').val() == auth.uid && ((root.child('controllerAssignments').child(auth.uid).child('ownerUid').val() == $uid && root.child('controllerAssignments').child(auth.uid).child('deviceId').val() == $deviceId) || root.child('controllerLinks').child(root.child('users').child($uid).child('devices').child($deviceId).child('controllerCode').val()).child('claimedAt').exists())";
const device = `auth != null && auth.token.ownerUid == $uid && auth.token.deviceId == $deviceId && root.child('users').child($uid).child('devices').child($deviceId).exists()`;
const str = (max, min = 1) => ({
  ".validate": `newData.isString() && newData.val().length >= ${min} && newData.val().length <= ${max}`,
});
const num = (min, max) => ({
  ".validate": `newData.isNumber() && newData.val() >= ${min} && newData.val() <= ${max}`,
});
const bool = { ".validate": "newData.isBoolean()" };
const exact = (v) => ({ ".validate": `newData.val() == '${v}'` });
const shape = (
  fields,
  required = Object.keys(fields),
  validation = "true",
) => ({
  ".validate": `newData.hasChildren(${JSON.stringify(required)}) && (${validation})`,
  ...fields,
  $other: { ".validate": false },
});
const climate = shape({
  power: bool,
  temperature: {
    ".validate":
      "newData.isNumber() && newData.val() >= 16 && newData.val() <= 30 && newData.val() % 1 == 0",
  },
  mode: {
    ".validate":
      "newData.val() == 'cool' || newData.val() == 'dry' || newData.val() == 'fan' || newData.val() == 'auto'",
  },
  fan: {
    ".validate":
      "newData.val() == 'auto' || newData.val() == 'low' || newData.val() == 'medium' || newData.val() == 'high'",
  },
  swing: bool,
});
const mapping = shape(
  {
    id: str(120),
    label: str(100),
    icon: {
      ".validate":
        "newData.isString() && newData.val().matches(/^(radio|power|thermometer|snowflake|fan|zap|moon|timer)$/)",
    },
    protocol: str(40),
    code: str(12000),
    bits: num(0, 1024),
    frequencyKhz: num(20, 60),
  },
  ["id", "label", "protocol", "code", "bits", "frequencyKhz"],
);
const deviceNode = shape(
  {
    name: str(80),
    controllerUid: str(128),
    controllerCode: {
      ".validate":
        "newData.isString() && newData.val().matches(/^([0-9]{6}|[a-f0-9]{64})$/)",
    },
    room: str(80),
    brand: str(60),
    model: str(100, 0),
    hardwareId: {
      ".validate":
        "newData.isString() && newData.val().matches(/^[a-zA-Z0-9_-]{3,80}$/) && (!data.exists() || newData.val() == data.val())",
    },
    createdAt: {
      ".validate":
        "newData.isNumber() && (!data.exists() || newData.val() == data.val())",
    },
    mappings: {
      $mappingId: { ...mapping, ".write": `(${owner}) || (${controller})` },
    },
  },
  ["name", "room", "brand", "model", "hardwareId", "createdAt"],
);
deviceNode[".write"] = `(${owner}) && (newData.exists() || (${recent}))`;
deviceNode[".read"] =
  `((${device}) && !data.child('controllerUid').exists()) || (${controller})`;
const telemetry = shape(
  {
    powerW: num(0, 100000),
    voltageV: num(0, 1000),
    currentA: num(0, 1000),
    energyKwh: num(0, 100000000),
    temperatureC: num(-50, 100),
    humidityPct: num(0, 100),
    climate,
    receivedAt: {
      ".validate":
        "newData.isNumber() && newData.val() <= now + 5000 && newData.val() >= now - 90000",
    },
  },
  ["powerW", "voltageV", "currentA", "energyKwh", "receivedAt"],
);
telemetry[".write"] =
  `(${device}) || (!newData.exists() && (${owner}) && (${recent}))`;
const schedule = shape(
  {
    deviceId: str(120),
    label: str(80),
    time: {
      ".validate":
        "newData.isString() && newData.val().matches(/^([01][0-9]|2[0-3]):[0-5][0-9]$/)",
    },
    days: {
      ".validate": "newData.hasChildren()",
      $index: {
        ".validate":
          "$index.matches(/^[0-6]$/) && newData.isNumber() && newData.val() >= 0 && newData.val() <= 6 && newData.val() % 1 == 0",
      },
    },
    enabled: bool,
    climate,
    createdAt: num(0, 9999999999999),
  },
  undefined,
  "root.child('users').child($uid).child('devices').child(newData.child('deviceId').val()).exists()",
);
schedule[".write"] = owner;
const commandDevice = `(${controller.replaceAll("$deviceId", "data.child('deviceId').val()")}) || (auth != null && root.child('users').child($uid).child('devices').child(data.child('deviceId').val()).exists() && auth.token.ownerUid == $uid && auth.token.deviceId == data.child('deviceId').val() && !root.child('users').child($uid).child('devices').child(data.child('deviceId').val()).child('controllerUid').exists())`;
const command = shape(
  {
    deviceId: {
      ".validate":
        "newData.isString() && (!data.exists() || newData.val() == data.val())",
    },
    kind: {
      ".validate":
        "(newData.val() == 'climate' || newData.val() == 'button' || newData.val() == 'learn') && (!data.exists() || newData.val() == data.val())",
    },
    mappingId: str(120),
    icon: {
      ".validate":
        "newData.isString() && newData.val().matches(/^(radio|power|thermometer|snowflake|fan|zap|moon|timer)$/)",
    },
    climate,
    label: str(100),
    status: {
      ".validate":
        "(!data.exists() && newData.val() == 'pending') || (data.exists() && ((data.val() == 'pending' && (newData.val() == 'acknowledged' || newData.val() == 'failed' || newData.val() == 'expired')) || ((data.val() == 'acknowledged' || data.val() == 'failed' || data.val() == 'expired') && newData.val() == data.val())))",
    },
    createdAt: {
      ".validate":
        "newData.isNumber() && ((!data.exists() && newData.val() == now) || (data.exists() && newData.val() == data.val()))",
    },
    expiresAt: {
      ".validate":
        "newData.isNumber() && ((!data.exists() && newData.val() > now && newData.val() <= now + 125000) || (data.exists() && newData.val() == data.val()))",
    },
    acknowledgedAt: num(0, 9999999999999),
    error: str(300),
  },
  ["deviceId", "kind", "mappingId", "status", "createdAt", "expiresAt"],
  "root.child('users').child($uid).child('devices').child(newData.child('deviceId').val()).exists()",
);
command[".write"] =
  `newData.exists() && ((!data.exists() && (${owner}) && root.child('users').child($uid).child('telemetry').child(newData.child('deviceId').val()).child('receivedAt').val() >= now - 90000 && (newData.child('kind').val() == 'learn' || root.child('users').child($uid).child('devices').child(newData.child('deviceId').val()).child('mappings').child(newData.child('mappingId').val()).exists())) || (data.exists() && (${commandDevice})))`;
command[".write"] = command[".write"].replace(
  "root.child('users').child($uid).child('telemetry').child(newData.child('deviceId').val()).child('receivedAt').val()",
  "(root.child('users').child($uid).child('devices').child(newData.child('deviceId').val()).child('controllerUid').exists() ? root.child('users').child($uid).child('controllers').child(newData.child('deviceId').val()).child('receivedAt').val() : root.child('users').child($uid).child('telemetry').child(newData.child('deviceId').val()).child('receivedAt').val())",
);
command[".write"] += ` || (!newData.exists() && (${owner}) && (${recent}))`;
const notice = shape({
  deviceId: str(120),
  title: str(100),
  body: str(1000),
  read: bool,
  createdAt: num(0, 9999999999999),
});
notice[".write"] =
  `auth != null && auth.token.ownerUid == $uid && auth.token.deviceId == newData.child('deviceId').val()`;
notice[".write"] += ` || (!newData.exists() && (${owner}) && (${recent}))`;
notice.read = { ...bool, ".write": owner };
const daily = shape(
  {
    deviceId: str(120),
    date: {
      ".validate":
        "newData.isString() && newData.val().matches(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/)",
    },
    energyKwh: num(0, 1000000),
    onSeconds: num(0, 86400),
  },
  ["deviceId", "date", "energyKwh"],
);
daily[".write"] =
  `auth != null && auth.token.ownerUid == $uid && auth.token.deviceId == newData.child('deviceId').val()`;
daily[".write"] =
  `(${daily[".write"]} && root.child('users').child($uid).child('devices').child(newData.child('deviceId').val()).exists()) || (!newData.exists() && (${owner}) && (${recent}))`;
const preferences = shape({
  rate: num(0.01, 1000),
  budget: num(1, 10000000),
  powerLimit: num(1, 100000),
  retentionMonths: {
    ".validate":
      "newData.val() == 1 || newData.val() == 3 || newData.val() == 6 || newData.val() == 12",
  },
  currency: exact("NIO"),
  timezone: exact("America/Managua"),
  alertsEnabled: bool,
});
preferences[".write"] = owner;
preferences[".read"] =
  `auth != null && auth.token.ownerUid == $uid && auth.token.deviceId != null`;
const deviceQuery = `auth != null && query.orderByChild == 'deviceId' && ((auth.token.ownerUid == $uid && query.equalTo == auth.token.deviceId && root.child('users').child($uid).child('devices').child(auth.token.deviceId).exists() && !root.child('users').child($uid).child('devices').child(auth.token.deviceId).child('controllerUid').exists()) || (${controller.replaceAll("$deviceId", "query.equalTo")}))`;
const controllerStatus = shape(
  {
    receivedAt: {
      ".validate":
        "newData.isNumber() && newData.val() >= now - 90000 && newData.val() <= now + 5000",
    },
    climate,
  },
  ["receivedAt"],
);
controllerStatus[".write"] =
  `(${controller}) || (!newData.exists() && (${owner}))`;
const linkOwner = owner.replaceAll("$uid", "newData.child('ownerUid').val()");
const link = shape(
  {
    ownerUid: str(128),
    deviceId: str(120),
    deviceUid: str(128),
    refreshToken: str(4096),
    expiresAt: num(0, 9999999999999),
    createdAt: num(0, 9999999999999),
    claimedAt: num(0, 9999999999999),
  },
  ["ownerUid", "deviceId", "deviceUid", "expiresAt", "createdAt"],
  "(!data.exists() && newData.hasChild('refreshToken') && newData.child('expiresAt').val() > now && newData.child('expiresAt').val() <= now + 605000) || (data.exists() && newData.child('ownerUid').val() == data.child('ownerUid').val() && newData.child('deviceId').val() == data.child('deviceId').val() && newData.child('deviceUid').val() == data.child('deviceUid').val() && newData.child('expiresAt').val() == data.child('expiresAt').val() && newData.child('createdAt').val() == data.child('createdAt').val())",
);
link[".read"] =
  "(auth != null && auth.uid == data.child('ownerUid').val()) || (data.exists() && data.child('expiresAt').val() > now && !data.child('claimedAt').exists() && root.child('users').child(data.child('ownerUid').val()).child('devices').child(data.child('deviceId').val()).child('controllerUid').val() == data.child('deviceUid').val())";
link[".write"] =
  `(${linkOwner}) || (!newData.exists() && (${owner.replaceAll("$uid", "data.child('ownerUid').val()")})) || (auth != null && auth.uid == data.child('deviceUid').val() && root.child('users').child(data.child('ownerUid').val()).child('devices').child(data.child('deviceId').val()).child('controllerUid').val() == auth.uid && data.child('expiresAt').val() > now && !data.child('claimedAt').exists() && newData.child('claimedAt').val() == now && !newData.child('refreshToken').exists())`;
const oldOwner = owner.replaceAll("$uid", "data.child('ownerUid').val()");
const pairing = shape(
  {
    ownerUid: str(128),
    deviceId: str(120),
    expiresAt: num(0, 9999999999999),
    createdAt: num(0, 9999999999999),
    requests: {
      $requestUid: {
        ...shape({ boardId: str(40), createdAt: num(0, 9999999999999) }),
        ".write":
          "auth != null && auth.uid == $requestUid && !data.exists() && newData.exists() && !root.child('controllerAssignments').child(auth.uid).exists() && root.child('controllerPairings').child($code).child('expiresAt').val() > now && root.child('users').child(root.child('controllerPairings').child($code).child('ownerUid').val()).child('devices').child(root.child('controllerPairings').child($code).child('deviceId').val()).child('controllerCode').val() == $code && newData.child('createdAt').val() == now",
      },
    },
  },
  ["ownerUid", "deviceId", "expiresAt", "createdAt"],
  "$code.matches(/^[0-9]{6}$/) && ((!data.exists() && !newData.hasChild('requests') && newData.child('createdAt').val() == now && newData.child('expiresAt').val() > now && newData.child('expiresAt').val() <= now + 605000) || (data.exists() && newData.child('ownerUid').val() == data.child('ownerUid').val() && newData.child('deviceId').val() == data.child('deviceId').val() && newData.child('createdAt').val() == data.child('createdAt').val() && newData.child('expiresAt').val() == data.child('expiresAt').val()))",
);
pairing[".read"] = oldOwner;
pairing[".write"] =
  `(!data.exists() && newData.exists() && (${linkOwner}) && root.child('users').child(newData.child('ownerUid').val()).child('devices').child(newData.child('deviceId').val()).exists()) || (!newData.exists() && (${oldOwner}))`;
const pairingProof =
  "root.child('controllerPairings').child(root.child('users').child(newData.child('ownerUid').val()).child('devices').child(newData.child('deviceId').val()).child('controllerCode').val())";
const assignment = shape(
  { ownerUid: str(128), deviceId: str(120), pairedAt: num(0, 9999999999999) },
  undefined,
  `newData.child('pairedAt').val() == now && ${pairingProof}.child('ownerUid').val() == auth.uid && ${pairingProof}.child('deviceId').val() == newData.child('deviceId').val() && ${pairingProof}.child('expiresAt').val() > now && ${pairingProof}.child('requests').child($controllerUid).exists()`,
);
assignment[".write"] =
  `(!data.exists() && newData.exists() && (${linkOwner})) || (!newData.exists() && ((${oldOwner}) || (!data.exists() && auth != null && (${permitted}) && auth.token.firebase.sign_in_provider == 'password')))`;
assignment[".read"] =
  `auth != null && (auth.uid == $controllerUid || (${oldOwner}))`;
fs.writeFileSync(
  "database.rules.json",
  JSON.stringify(
    {
      rules: {
        ".read": false,
        ".write": false,
        controllerPairings: { $code: pairing },
        controllerAssignments: { $controllerUid: assignment },
        controllerLinks: {
          $code: {
            ...link,
            ".validate": `$code.matches(/^[a-f0-9]{64}$/) && (${link[".validate"]})`,
          },
        },
        users: {
          $uid: {
            ".read": owner,
            devices: { ".indexOn": ["name"], $deviceId: deviceNode },
            telemetry: {
              ".write": `!newData.exists() && (${owner}) && (${recent})`,
              $deviceId: telemetry,
            },
            controllers: { $deviceId: controllerStatus },
            daily: {
              ".write": `!newData.exists() && (${owner}) && (${recent})`,
              ".indexOn": ["date"],
              $day: daily,
            },
            settings: { preferences },
            schedules: {
              ".read": deviceQuery,
              ".indexOn": ["deviceId"],
              $schedule: schedule,
            },
            commands: {
              ".read": deviceQuery,
              ".indexOn": ["createdAt", "deviceId"],
              $command: command,
            },
            notifications: { ".indexOn": ["createdAt"], $notification: notice },
          },
        },
      },
    },
    null,
    2,
  ),
);
