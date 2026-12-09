import {
  defaultClimate,
  defaults,
  localDate,
  type Daily,
  type Device,
  type Telemetry,
  type Command,
  type Schedule,
  type Notice,
  type Preferences,
  type Mapping,
} from "./domain";
export type DemoData = {
  devices: Device[];
  telemetry: Telemetry[];
  daily: Daily[];
  preferences: Preferences;
  notices: Notice[];
  commands: Command[];
  schedules: Schedule[];
  mappings: Mapping[];
};
export const demoDevices: Device[] = [
  {
    id: "sala",
    name: "Split Inverter Sala",
    room: "Sala de estar",
    brand: "LG",
    model: "DualCool · 18,000 BTU",
    hardwareId: "ESP-DEMO-001",
  },
  {
    id: "principal",
    name: "Aire Principal",
    room: "Habitación principal",
    brand: "Midea",
    model: "Inverter · 12,000 BTU",
    hardwareId: "ESP-DEMO-002",
  },
  {
    id: "oficina",
    name: "Mini Split Oficina",
    room: "Oficina",
    brand: "Carrier",
    model: "Inverter · 9,000 BTU",
    hardwareId: "ESP-DEMO-003",
  },
];
export function makeDemo(): DemoData {
  if (import.meta.env.PROD)
    return {
      devices: [],
      telemetry: [],
      daily: [],
      preferences: defaults,
      notices: [],
      commands: [],
      schedules: [],
      mappings: [],
    };
  const now = Date.now();
  const daily: Daily[] = [];
  for (let i = 0; i < 90; i++) {
    const date = new Date(now - i * 86400000);
    for (let j = 0; j < 3; j++)
      daily.push({
        id: `${i}-${j}`,
        date: localDate(date),
        deviceId: demoDevices[j].id,
        onSeconds: 7200 + ((i + j) % 5) * 1800,
        energyKwh: Number(
          ((j === 2 ? 0.4 : 2.3) + ((i * 7 + j * 3) % 13) / 10).toFixed(2),
        ),
      });
  }
  return {
    devices: demoDevices,
    telemetry: demoDevices.map(
      (d, i) =>
        ({
          id: d.id,
          powerW: [780, 420, 1.8][i],
          voltageV: 220 + i,
          currentA: [3.55, 1.9, 0.008][i],
          energyKwh: [86.4, 42.1, 14.3][i],
          temperatureC: [25, 26, 28][i],
          humidityPct: [54, 58, 61][i],
          climate: {
            ...defaultClimate,
            power: i < 2,
            temperature: [22, 24, 24][i],
          },
          receivedAt: now,
        }) satisfies Telemetry,
    ),
    daily,
    preferences: defaults,
    notices: [
      {
        id: "demo-info",
        title: "Vista de demostración",
        body: "Las mediciones son ejemplos. Los controles no ejecutan acciones físicas.",
        read: false,
        createdAt: now,
      },
    ],
    commands: [],
    schedules: [],
    mappings: [],
  };
}
