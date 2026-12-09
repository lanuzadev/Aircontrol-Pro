import { useState } from "react";
import { localDate, decimal, money, type Daily, type Device } from "./domain";
import MonthlyConsumption from "./MonthlyConsumption";
type Period = "day" | "week" | "month";
export function historyPoints(
  daily: Daily[],
  date: string,
  period: Period,
  usage: boolean,
  devices: Device[],
) {
  const read = (rows: Daily[]) => ({
    value: rows.reduce(
      (sum, row) => sum + (usage ? (row.onSeconds ?? 0) / 3600 : row.energyKwh),
      0,
    ),
    recorded: rows.some((row) => !usage || row.onSeconds !== undefined),
  });
  if (period === "day")
    return devices.map((device) => ({
      key: device.id,
      label: device.name,
      ...read(
        daily.filter((row) => row.date === date && row.deviceId === device.id),
      ),
    }));
  const anchor = new Date(`${date}T12:00:00Z`);
  if (period === "week")
    anchor.setUTCDate(anchor.getUTCDate() - ((anchor.getUTCDay() + 6) % 7));
  else anchor.setUTCDate(1);
  const count =
    period === "week"
      ? 7
      : new Date(
          Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0),
        ).getUTCDate();
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(anchor);
    day.setUTCDate(day.getUTCDate() + index);
    const key = day.toISOString().slice(0, 10);
    return {
      key,
      label: new Intl.DateTimeFormat("es-NI", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "America/Managua",
      }).format(day),
      ...read(daily.filter((row) => row.date === key)),
    };
  });
}
export default function EnergyHistory({
  daily,
  rate,
  devices,
}: {
  daily: Daily[];
  rate: number;
  devices: Device[];
}) {
  const [period, setPeriod] = useState<Period>("month"),
    [usage, setUsage] = useState(false),
    [deviceId, setDeviceId] = useState("all"),
    [date, setDate] = useState(localDate);
  const selectedDevices =
    deviceId === "all"
      ? devices
      : devices.filter((device) => device.id === deviceId);
  const rows = daily.filter(
    (row) => deviceId === "all" || row.deviceId === deviceId,
  );
  const points = historyPoints(rows, date, period, usage, selectedDevices);
  const relevantRows = rows.filter((row) =>
    period === "day"
      ? row.date === date
      : points.some((point) => point.key === row.date),
  );
  const recorded = points.some((point) => point.recorded),
    total = points.reduce((sum, point) => sum + point.value, 0),
    maximum = Math.max(...points.map((point) => point.value), usage ? 1 : 0.1);
  const unit = usage ? "h" : "kWh";
  return (
    <section className="energy-history">
      <div className="history-controls">
        <div className="segmented" aria-label="Período de consumo">
          {(
            [
              ["day", "Día"],
              ["week", "Semana"],
              ["month", "Mes"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              aria-pressed={period === value}
              className={period === value ? "active" : ""}
              onClick={() => setPeriod(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Aire acondicionado</span>
          <select
            aria-label="Aire acondicionado"
            value={deviceId}
            onChange={(event) => setDeviceId(event.target.value)}
          >
            <option value="all">Todos los aires</option>
            {devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.name}
              </option>
            ))}
          </select>
        </label>
        <div className="segmented" aria-label="Dato del gráfico">
          <button
            aria-pressed={!usage}
            className={!usage ? "active" : ""}
            onClick={() => setUsage(false)}
          >
            Consumo
          </button>
          <button
            aria-pressed={usage}
            className={usage ? "active" : ""}
            onClick={() => setUsage(true)}
          >
            Horas encendido
          </button>
        </div>
      </div>
      {period === "month" && !usage ? (
        <MonthlyConsumption daily={rows} rate={rate} />
      ) : (
        <>
          <div className="consumption-heading">
            <h2>
              {usage ? "Tiempo encendido" : "Consumo"} ·{" "}
              {period === "day" ? "día" : period === "week" ? "semana" : "mes"}
            </h2>
            <label className="field history-date">
              <span className="sr-only">Fecha del gráfico</span>
              <input
                aria-label="Fecha del gráfico"
                type={period === "month" ? "month" : "date"}
                value={period === "month" ? date.slice(0, 7) : date}
                max={period === "month" ? localDate().slice(0, 7) : localDate()}
                onChange={(event) =>
                  event.target.value &&
                  setDate(
                    period === "month"
                      ? `${event.target.value}-01`
                      : event.target.value,
                  )
                }
              />
            </label>
          </div>
          <div className="monthly-chart-card">
            <div className="monthly-chart-header period-summary">
              <div>
                <span className="eyebrow">
                  {usage ? "HORAS REGISTRADAS" : "CONSUMO REGISTRADO"}
                </span>
                <strong>
                  {recorded ? `${decimal(total, 2)} ${unit}` : "Sin registro"}
                </strong>
              </div>
              {!usage && recorded && (
                <div>
                  <span className="eyebrow">COSTO ESTIMADO</span>
                  <strong className="monthly-cost">
                    {money(total * rate)}
                  </strong>
                </div>
              )}
            </div>
            <div
              className="period-chart"
              role="group"
              aria-label={
                usage ? "Gráfico de horas encendido" : "Gráfico de consumo"
              }
            >
              {points.map((point) => (
                <div className="period-column" key={point.key}>
                  <div className="period-bar-space">
                    <span className="period-value">
                      {point.recorded
                        ? `${decimal(point.value, 2)} ${unit}`
                        : "—"}
                    </span>
                    {point.recorded && (
                      <div
                        className="monthly-bar"
                        style={{ height: `${(point.value / maximum) * 100}%` }}
                      />
                    )}
                  </div>
                  <span>{point.label}</span>
                </div>
              ))}
            </div>
            {!recorded && (
              <p className="monthly-empty">
                {usage
                  ? "No hay horas de uso registradas. La ESP32 debe enviar onSeconds en los datos diarios."
                  : "No hay consumo registrado para este período."}
              </p>
            )}
            {usage &&
              recorded &&
              relevantRows.some((row) => row.onSeconds === undefined) && (
                <p className="monthly-chart-note">
                  Total parcial: algunos registros no incluyen horas de uso.
                </p>
              )}
            <p className="monthly-chart-note">
              {usage
                ? "Horas efectivas encendido, registradas por el equipo. Al sumar varios aires, las horas pueden superar la duración del período."
                : period === "day"
                  ? "Consumo del día por aire acondicionado."
                  : "Cada barra representa un día del período seleccionado."}
            </p>
          </div>
        </>
      )}
    </section>
  );
}
