import { describe, expect, it } from "vitest";
import { searchInstruments, TYPO_SCORE } from "./instrumentSearch";

const INSTRUMENTS = [
  { id: "U-A01", description: "Centrifuge", sub_type: "", parameter: "Speed", unit: "RPM" },
  { id: "U-A02", description: "Tachometer", sub_type: "Non Contact Type", parameter: "Speed", unit: "RPM" },
  { id: "U-D03", description: "Digital Vernier Caliper", sub_type: "", parameter: "Length", unit: "mm" },
  { id: "U-D04", description: "Vernier Caliper", sub_type: "", parameter: "Length", unit: "mm" },
  { id: "U-P01", description: "Digital Pressure Gauge", sub_type: "Hydraulic", parameter: "Pressure", unit: "bar" },
  { id: "U-P05", description: "Pressure Indicator", sub_type: "", parameter: "Pressure", unit: "bar" },
  { id: "U-P10", description: "Pressure Indicator", sub_type: "Pneumatic", parameter: "Pressure", unit: "bar" },
  { id: "U-T01", description: "Digital Thermohygrometer", sub_type: "", parameter: "Temperature", unit: "°C" },
  { id: "U-T04", description: "Temperature Gauge", sub_type: "", parameter: "Temperature", unit: "°C" },
  { id: "U-E01", description: "Digital Multimeter", sub_type: "", parameter: "Electrical", unit: "V" },
];

const ids = (query) => searchInstruments(INSTRUMENTS, query).map((r) => r.id);

describe("searchInstruments", () => {
  it("matches IDs with or without prefix and leading zeros", () => {
    expect(ids("a1")[0]).toBe("U-A01");
    expect(ids("U-A01")[0]).toBe("U-A01");
    expect(ids("u-a01")[0]).toBe("U-A01");
  });

  it("offers a near-miss for a mistyped ID", () => {
    const results = searchInstruments(INSTRUMENTS, "A101");
    expect(results[0].id).toBe("U-A01");
    expect(results[0]._score).toBe(TYPO_SCORE);
  });

  it("matches description prefixes and typos", () => {
    expect(ids("tacho")).toEqual(["U-A02"]);
    expect(ids("tachmeter")[0]).toBe("U-A02");
  });

  it("ranks multi-word description matches", () => {
    expect(ids("digital vernier")[0]).toBe("U-D03");
  });

  it("returns nothing for nonsense or blank queries", () => {
    expect(ids("zzqxw")).toEqual([]);
    expect(ids("")).toEqual([]);
  });

  it("respects the result limit", () => {
    expect(searchInstruments(INSTRUMENTS, "pressure", 2)).toHaveLength(2);
  });
});
