import { describe, expect, it } from "vitest";
import { capRangeToAuthorized, generateAutomatedReadings } from "./readings";

// U-D03 Digital Vernier Caliper is authorized for 0–600 mm in uuc_final.
const caliper = (overrides = {}) => ({
  instrumentId: "U-D03",
  uuc_id: "U-D03",
  descriptionOfUUC: "Digital Vernier Caliper",
  unit: "mm",
  uucData: { id: "U-D03", unit: "mm" },
  authorized_range_min: 0,
  authorized_range_max: 600,
  rangeMin: "0",
  rangeMax: "1000",
  leastCount: "0.01",
  accuracy: "0.03",
  ...overrides,
});

const maxPoint = (readings) =>
  Math.max(...readings.points.map((p) => Number(p.nominal ?? p.standard ?? p.value ?? p.point ?? 0)));

describe("capRangeToAuthorized", () => {
  it("caps a caliper range above its authorized max, keeping the string type", () => {
    const capped = capRangeToAuthorized(caliper());
    expect(capped.rangeMax).toBe("600");
    expect(capped.rangeMin).toBe("0");
  });

  it("does not change the row it was given (the certificate keeps the typed range)", () => {
    const row = caliper();
    capRangeToAuthorized(row);
    expect(row.rangeMax).toBe("1000");
  });

  it("leaves an in-range row untouched", () => {
    const row = caliper({ rangeMax: "300" });
    expect(capRangeToAuthorized(row)).toBe(row);
  });

  it("leaves a row alone when its unit differs from the authorized unit", () => {
    const row = caliper({ unit: "inch", rangeMax: "40" });
    expect(capRangeToAuthorized(row)).toBe(row);
  });

  it("leaves pressure rows to getClampedLimits", () => {
    const row = { instrumentId: "U-P01", unit: "psi", authorized_range_min: 0, authorized_range_max: 700, rangeMin: "0", rangeMax: "5000" };
    expect(capRangeToAuthorized(row)).toBe(row);
  });

  it("leaves test rows alone", () => {
    const row = caliper({ is_test_row: true });
    expect(capRangeToAuthorized(row)).toBe(row);
  });
});

describe("generateAutomatedReadings with an out-of-range caliper", () => {
  it("builds the results table only up to the authorized 600 mm", () => {
    const readings = generateAutomatedReadings(caliper());
    expect(readings.points.length).toBeGreaterThan(0);
    expect(maxPoint(readings)).toBeLessThanOrEqual(600);
  });

  it("matches the table for a row typed as 0–600", () => {
    const shape = (r) => r.points.length;
    expect(shape(generateAutomatedReadings(caliper()))).toBe(
      shape(generateAutomatedReadings(caliper({ rangeMax: "600" }))),
    );
  });
});
