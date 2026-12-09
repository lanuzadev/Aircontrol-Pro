export const timezone = "America/Managua";
export type Climate = {
  power: boolean;
  temperature: number;
  mode: "cool" | "dry" | "fan" | "auto";
  fan: "auto" | "low" | "medium" | "high";
  swing: boolean;
};
export type Device = {
  id: string;
  name: string;
  room: string;
  brand: string;
  model: string;
  hardwareId: string;
  controllerUid?: string;
  controllerCode?: string;
  createdAt?: unknown;
};
export type Telemetry = {
  id: string;
  powerW: number;
  voltageV: number;
  currentA: number;
  energyKwh: number;
  temperatureC?: number;
  humidityPct?: number;
  climate?: Climate;
  receivedAt: unknown;
};
export type ControllerStatus = {
  id: string;
  receivedAt: number;
  climate?: Climate;
};
export type Mapping = {
  id: string;
  label: string;
  icon?: string;
  protocol: string;
  code: string;
  bits: number;
  frequencyKhz: number;
};
export type Command = {
  id: string;
  deviceId: string;
  kind: "climate" | "learn" | "button";
  label?: string;
  icon?: string;
  climate?: Climate;
  mappingId?: string;
  status: "pending" | "acknowledged" | "failed" | "expired";
  createdAt: unknown;
  expiresAt: unknown;
  error?: string;
};
export type Schedule = {
  id: string;
  deviceId: string;
  label: string;
  time: string;
  days: number[];
  enabled: boolean;
  climate: Climate;
};
export type Notice = {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: unknown;
};
export type Daily = {
  id: string;
  date: string;
  deviceId: string;
  energyKwh: number;
  onSeconds?: number;
};
export type Preferences = {
  rate: number;
  budget: number;
  powerLimit: number;
  retentionMonths: number;
  currency: "NIO";
  timezone: "America/Managua";
  alertsEnabled: boolean;
};
export const defaults: Preferences = {
  rate: 6.85,
  budget: 1200,
  powerLimit: 3000,
  retentionMonths: 12,
  currency: "NIO",
  timezone,
  alertsEnabled: true,
};
export const defaultClimate: Climate = {
  power: false,
  temperature: 24,
  mode: "cool",
  fan: "auto",
  swing: false,
};
export const modeLabels = {
  cool: "Frío",
  dry: "Seco",
  fan: "Ventilación",
  auto: "Auto",
};
export const fanLabels = {
  auto: "Auto",
  low: "Baja",
  medium: "Media",
  high: "Alta",
};
export function millis(value: unknown): number {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "toMillis" in value)
    return (value as { toMillis: () => number }).toMillis();
  return 0;
}
export function fresh(t?: Telemetry, now = Date.now()) {
  return (
    !!t &&
    now - millis(t.receivedAt) < 90000 &&
    now >= millis(t.receivedAt) - 5000
  );
}
export function freshController(c?: ControllerStatus, now = Date.now()) {
  return (
    !!c &&
    now - c.receivedAt < 90000 &&
    now >= c.receivedAt - 5000
  );
}
export function money(n: number) {
  return new Intl.NumberFormat("es-NI", {
    style: "currency",
    currency: "NIO",
    maximumFractionDigits: 2,
  }).format(n);
}
export function decimal(n: number, d = 1) {
  return new Intl.NumberFormat("es-NI", { maximumFractionDigits: d }).format(n);
}
export function localDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function csv(rows: (string | number)[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((cell) => {
            let s = String(cell);
            if (/^[=+@-]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
export function mappingKey(c: Climate) {
  return `state_${c.power ? "on" : "off"}_${c.temperature}_${c.mode}_${c.fan}_${c.swing ? "swing" : "fixed"}`;
}
export function chartDays(daily: Daily[], days: number, now = new Date()) {
  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    const date = localDate(d);
    result.push({
      date,
      value: daily
        .filter((x) => x.date === date)
        .reduce((a, b) => a + b.energyKwh, 0),
    });
  }
  return result;
}
export function monthlySeries(daily: Daily[], year: number) {
  return Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, "0")}`;
    const rows = daily.filter((d) => d.date.startsWith(key));
    return {
      key,
      value: rows.reduce((sum, d) => sum + d.energyKwh, 0),
      recorded: rows.length > 0,
    };
  });
}
