import { useEffect, useRef, useState } from "react";
import { Leaf, BarChart3 } from "lucide-react";
import { decimal, localDate, money, type Daily, monthlySeries } from "./domain";
export default function MonthlyConsumption({
  daily,
  rate,
}: {
  daily: Daily[];
  rate: number;
}) {
  const current = localDate(),
    currentYear = Number(current.slice(0, 4));
  const years = [
    ...new Set([currentYear, ...daily.map((d) => Number(d.date.slice(0, 4)))]),
  ].sort((a, b) => b - a);
  const [year, setYear] = useState(currentYear),
    [month, setMonth] = useState(Number(current.slice(5, 7)) - 1);
  const series = monthlySeries(daily, year),
    selected = series[month],
    previous = month ? series[month - 1] : monthlySeries(daily, year - 1)[11];
  const hasPrevious =
      selected.recorded && previous.recorded && previous.value > 0,
    change = hasPrevious
      ? ((selected.value - previous.value) / previous.value) * 100
      : null;
  const isPartial = selected.key === current.slice(0, 7),
    history = series.slice(0, month).filter((m) => m.recorded),
    average = history.length
      ? history.reduce((s, m) => s + m.value, 0) / history.length
      : 0;
  const below =
    selected.recorded && average > 0 && !isPartial
      ? ((average - selected.value) / average) * 100
      : null;
  const highest = Math.max(...series.map((m) => m.value), 0.1),
    magnitude = 10 ** Math.floor(Math.log10(highest)),
    max = Math.ceil(highest / magnitude) * magnitude,
    step = max / 10;
  const firstRecorded = series.findIndex((m) => m.recorded),
    startMonth =
      firstRecorded >= 0
        ? firstRecorded
        : year === currentYear
          ? Number(current.slice(5, 7)) - 1
          : 0;
  const visible = series.slice(startMonth),
    scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const column = Math.max(visible.length * 96, 320) / visible.length;
    el.scrollLeft = Math.max(
      0,
      (month - startMonth) * column - el.clientWidth / 2 + column / 2,
    );
  }, [year, month, startMonth]);
  const precision = step < 0.01 ? 4 : step < 1 ? 2 : 0;
  function monthLabel(index: number, long = false) {
    return new Intl.DateTimeFormat("es-NI", {
      month: long ? "long" : "short",
      timeZone: "America/Managua",
    }).format(new Date(Date.UTC(year, index, 15, 12)));
  }
  return (
    <section className="monthly-consumption">
      <div className="consumption-heading">
        <h2>Gráficos de Consumo</h2>
        <label className="year-selector">
          <span className="sr-only">Año del gráfico</span>
          <select
            value={year}
            onChange={(e) => {
              setYear(+e.target.value);
              setMonth(
                +e.target.value === currentYear
                  ? Number(current.slice(5, 7)) - 1
                  : 11,
              );
            }}
          >
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
      </div>
      <div
        className={`history-badge ${below !== null && below > 0 ? "saving" : ""}`}
      >
        <Leaf size={19} />
        <span>
          {isPartial
            ? "Mes en curso · consumo acumulado"
            : below !== null && below > 0
              ? `${decimal(below, 1)}% bajo el promedio de meses con registros (${money(average * rate)}/mes)`
              : history.length
                ? `Promedio de meses con registros: ${decimal(average, 2)} kWh`
                : "Aún no hay suficiente historial para comparar"}
        </span>
      </div>
      <div className="monthly-chart-card">
        <div className="monthly-chart-header">
          <h3>Consumo Mensual</h3>
          <p>Visualización del consumo energético histórico de {year}</p>
          <div className="monthly-stats">
            <div>
              <span>PERÍODO</span>
              <strong className="month-name">
                {monthLabel(month, true)} {year}
              </strong>
            </div>
            <div>
              <span>CONSUMO</span>
              <strong className="monthly-energy">
                {selected.recorded ? decimal(selected.value, 2) : "—"}
                {selected.recorded && <small> kWh</small>}
              </strong>
            </div>
            <div>
              <span>COSTO ESTIMADO</span>
              <strong className="monthly-cost">
                {selected.recorded ? money(selected.value * rate) : "—"}
              </strong>
            </div>
            <div>
              <span>
                {isPartial ? "ACUMULADO VS MES ANTERIOR" : "VS MES ANTERIOR"}
              </span>
              <strong
                className={
                  change !== null && change <= 0
                    ? "monthly-down"
                    : "monthly-change"
                }
              >
                {change === null
                  ? "—"
                  : `${change > 0 ? "+" : ""}${decimal(change, 1)}%`}
              </strong>
              <small>
                {hasPrevious
                  ? `${money((selected.value - previous.value) * rate)} estimado`
                  : "Sin comparación disponible"}
              </small>
            </div>
          </div>
        </div>
        <div className="monthly-plot-wrap">
          <div className="monthly-axis" aria-hidden="true">
            {Array.from({ length: 11 }, (_, i) => (
              <span key={i} style={{ top: `${i * 10}%` }}>
                {decimal(max - i * step, precision)} kWh
              </span>
            ))}
          </div>
          <div className="monthly-scroll" ref={scroll}>
            <div
              className="monthly-plot"
              style={{ minWidth: Math.max(visible.length * 96, 320) }}
              role="group"
              aria-label={`Consumo mensual de ${year}. Selecciona un mes para ver el resumen.`}
            >
              <div className="monthly-grid" aria-hidden="true">
                {Array.from({ length: 11 }, (_, i) => (
                  <i key={i} style={{ top: `${i * 10}%` }} />
                ))}
              </div>
              <div className="monthly-bars">
                {visible.map((m, offset) => {
                  const i = offset + startMonth;
                  return (
                    <button
                      key={m.key}
                      className={`monthly-column ${i === month ? "selected" : ""}`}
                      aria-pressed={i === month}
                      aria-label={`${monthLabel(i, true)} ${year}: ${m.recorded ? `${decimal(m.value, 2)} kWh` : "sin registros"}`}
                      onClick={() => setMonth(i)}
                      title={
                        m.recorded
                          ? `${decimal(m.value, 2)} kWh · ${money(m.value * rate)}`
                          : "Sin registros"
                      }
                    >
                      <span className="monthly-bar-space">
                        {m.recorded && m.value > 0 ? (
                          <span
                            className="monthly-bar"
                            style={{ height: `${(m.value / max) * 100}%` }}
                          />
                        ) : (
                          <span className="monthly-no-data">
                            {m.recorded ? "0" : "—"}
                          </span>
                        )}
                      </span>
                      <span className="monthly-month">
                        {monthLabel(i)}
                        <small>{year}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        {!selected.recorded && (
          <p className="monthly-empty">
            <BarChart3 size={15} />
            No hay registros para este mes.
          </p>
        )}
        <p className="monthly-chart-note">
          Selecciona una barra para ver el período. Costos calculados con tu
          tarifa actual.
        </p>
        <details className="chart-table monthly-data">
          <summary>Ver datos del gráfico</summary>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Mes</th>
                  <th>Consumo</th>
                  <th>Costo estimado</th>
                </tr>
              </thead>
              <tbody>
                {series.map((m, i) => (
                  <tr key={m.key}>
                    <td>
                      {monthLabel(i, true)} {year}
                    </td>
                    <td>
                      {m.recorded
                        ? `${decimal(m.value, 2)} kWh`
                        : "Sin registros"}
                    </td>
                    <td>{m.recorded ? money(m.value * rate) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  );
}
