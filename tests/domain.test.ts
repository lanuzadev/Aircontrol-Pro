import { describe, it, expect } from "vitest";
import {
  csv,
  fresh,
  chartDays,
  mappingKey,
  defaultClimate,
  localDate,
  monthlySeries,
} from "../src/domain";
describe("integridad de mediciones y exportaciones", () => {
  it("agrega meses y distingue cero medido de ausencia de registros", () => {
    const series = monthlySeries(
      [
        { id: "a", deviceId: "sala", date: "2026-04-01", energyKwh: 0.1 },
        { id: "b", deviceId: "principal", date: "2026-04-02", energyKwh: 0.1 },
        { id: "c", deviceId: "sala", date: "2026-05-01", energyKwh: 0 },
        { id: "d", deviceId: "sala", date: "2025-04-01", energyKwh: 99 },
      ],
      2026,
    );
    expect(series[3]).toEqual({ key: "2026-04", value: 0.2, recorded: true });
    expect(series[4]).toEqual({ key: "2026-05", value: 0, recorded: true });
    expect(series[5]).toEqual({ key: "2026-06", value: 0, recorded: false });
    expect(series).toHaveLength(12);
  });
  it("solo permite control con una medición reciente", () => {
    const t = { receivedAt: 1000 } as Parameters<typeof fresh>[0];
    expect(fresh(t, 90000)).toBe(true);
    expect(fresh(t, 91001)).toBe(false);
    expect(fresh(t, 0)).toBe(true);
    expect(fresh({ receivedAt: 10000 } as typeof t, 0)).toBe(false);
    expect(fresh(undefined)).toBe(false);
  });
  it("protege CSV contra fórmulas y escapa comillas", () => {
    expect(csv([["=CMD()", 'A"B', 2]])).toBe('\uFEFF"\'=CMD()","A""B","2"');
  });
  it("agrupa equipos por día y rellena días vacíos", () => {
    const result = chartDays(
      [
        { id: "1", date: "2026-10-12", deviceId: "a", energyKwh: 2 },
        { id: "2", date: "2026-10-12", deviceId: "b", energyKwh: 3 },
      ],
      2,
      new Date("2026-10-12T18:00:00Z"),
    );
    expect(result).toEqual([
      { date: "2026-10-11", value: 0 },
      { date: "2026-10-12", value: 5 },
    ]);
  });
  it("fecha y clave IR son estables", () => {
    expect(localDate(new Date("2026-10-13T04:00:00Z"))).toBe("2026-10-12");
    expect(mappingKey(defaultClimate)).toBe("state_off_24_cool_auto_fixed");
  });
});
