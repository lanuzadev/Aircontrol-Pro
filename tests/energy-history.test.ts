import { describe, it, expect } from "vitest";
import { historyPoints } from "../src/EnergyHistory";
import type { Daily, Device } from "../src/domain";
const devices: Device[] = [
  {
    id: "a",
    name: "A",
    room: "Sala",
    brand: "LG",
    model: "",
    hardwareId: "ESP_A",
  },
];
describe("Períodos y horas de uso", () => {
  const daily: Daily[] = [
    {
      id: "1",
      deviceId: "a",
      date: "2026-10-12",
      energyKwh: 2,
      onSeconds: 7200,
    },
    { id: "2", deviceId: "a", date: "2026-10-13", energyKwh: 1 },
  ];
  it("día por equipo y energía real", () =>
    expect(
      historyPoints(daily, "2026-10-12", "day", false, devices)[0].value,
    ).toBe(2));
  it("semana empieza lunes y conserva días sin datos", () => {
    const points = historyPoints(daily, "2026-10-14", "week", true, devices);
    expect(points).toHaveLength(7);
    expect(points[0].key).toBe("2026-10-12");
    expect(points[0].value).toBe(2);
    expect(points[1].recorded).toBe(false);
  });
  it("febrero bisiesto y cero registrado son diferentes de ausencia", () => {
    const rows = [{ ...daily[0], date: "2024-02-29", onSeconds: 0 }];
    const points = historyPoints(rows, "2024-02-10", "month", true, devices);
    expect(points).toHaveLength(29);
    expect(points[28].recorded).toBe(true);
    expect(points[28].value).toBe(0);
    expect(points[0].recorded).toBe(false);
  });
});
