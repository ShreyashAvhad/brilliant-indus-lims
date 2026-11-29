import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const m = require("./matching.js");
const uucFinal = require("./__fixtures__/uuc_final.json");
const masterRows = require("./__fixtures__/master_fullnfinal.json");

const masterRow = (id) => masterRows.find((row) => row.id === id);
const mapped = (...ids) => ids.map((id) => m.mapMaster(masterRow(id)));
const response = (name) => require(`./__fixtures__/responses/${name}.json`);

// Mirrors the pure part of GET /api/match-master in server/index.js, with the
// Supabase reads replaced by the fixture rows.
function matchMaster(query) {
  const uucId = String(query.uuc_id || "").trim();
  const finalRows = uucFinal[uucId];
  const ordered = [...finalRows].sort((a, b) => {
    const sa = Number(m.firstVal(a, m.SR_KEYS, 0)) || 0;
    const sb = Number(m.firstVal(b, m.SR_KEYS, 0)) || 0;
    return sa - sb;
  });
  const userRange = m.parseUserRange(query);
  const selected = m.selectFinalRow(ordered, userRange);
  const envelope = m.authorizedEnvelope(ordered);
  const uuc = m.mapUucFinal(selected, uucId, envelope);
  const cmc_bands = m.mapCmcBands(ordered);
  uuc.cmc_bands = cmc_bands;
  const rowsUsed = m.contributingRows(ordered, m.parseUserSpan(query), selected);
  const usedR09 =
    String(uuc.result_used || "").toUpperCase() === "R-09" ||
    String(uucId).toUpperCase().includes("U-T01") ||
    rowsUsed.some(
      (row) => String(m.firstVal(row, m.RESULT_USED_KEYS) || "").trim().toUpperCase() === "R-09",
    );
  if (usedR09) m.applyThermoHygrometerUuc(uuc, rowsUsed.length ? rowsUsed : ordered);
  else if (rowsUsed.length > 1) m.applyCompoundUuc(uuc, rowsUsed);
  const masterIds = m.dedupeIds(
    rowsUsed.flatMap((row) => m.parseMasterIds(m.firstVal(row, m.MASTER_USED_KEYS))),
  );
  const masters = masterIds.map((id) => masterRow(id)).filter(Boolean).map(m.mapMaster);
  const userSpan = m.parseUserSpan(query);
  const matchedMasters =
    m.isHydraulicPressureGaugeId(uucId) && userRange != null
      ? m.selectCoveringMaster(masters, userRange)
      : m.isCompoundOrVacuumGaugeId(uucId) && userSpan
        ? m.selectDualGaugeMasters(masters, userSpan)
        : masters;
  return {
    masters: matchedMasters,
    uuc,
    result_used: uuc.result_used,
    cmc_min: uuc.cmc_min,
    cmc_max: uuc.cmc_max,
    cmc_unit: uuc.cmc_unit,
    cmc_bands,
    unit: uuc.unit,
    parameter: uuc.parameter,
    range_min: uuc.range_min,
    range_max: uuc.range_max,
    rh_range_min: uuc.rh_range_min,
    rh_range_max: uuc.rh_range_max,
    range_text: uuc.range_text,
    make: uuc.make,
    accuracy: uuc.accuracy,
    resolution: uuc.resolution,
    authorized_range_min: uuc.authorized_range_min,
    authorized_range_max: uuc.authorized_range_max,
  };
}

describe("match-master pipeline reproduces captured API responses", () => {
  const cases = [
    ["p01_0_10", { uuc_id: "U-P01", rangeMin: "0", rangeMax: "10" }],
    ["p01_0_600", { uuc_id: "U-P01", rangeMin: "0", rangeMax: "600" }],
    ["p01_norange", { uuc_id: "U-P01" }],
    ["p06_m1_10", { uuc_id: "U-P06", rangeMin: "-1", rangeMax: "10" }],
    ["p09_m1_10", { uuc_id: "U-P09", rangeMin: "-1", rangeMax: "10" }],
    ["t01", { uuc_id: "U-T01" }],
    ["a02_10_100000", { uuc_id: "U-A02", rangeMin: "10", rangeMax: "100000" }],
    ["d03", { uuc_id: "U-D03" }],
  ];
  it.each(cases)("%s", (name, query) => {
    expect(JSON.stringify(matchMaster(query))).toBe(JSON.stringify(response(name)));
  });
});

describe("firstVal", () => {
  it("returns the first non-empty key", () => {
    expect(m.firstVal({ a: "", b: null, c: 0 }, ["a", "b", "c"])).toBe(0);
    expect(m.firstVal({ "Range Min": "35" }, m.RANGE_MIN_KEYS)).toBe("35");
    expect(m.firstVal(null, ["a"], "fb")).toBe("fb");
    expect(m.firstVal({}, ["a"], "fb")).toBe("fb");
  });
});

describe("gauge id classification", () => {
  it("hydraulic pressure gauges", () => {
    for (const id of ["U-P01", "U-P02", "U-P05", "U-P08", "P-01"]) {
      expect(m.isHydraulicPressureGaugeId(id)).toBe(true);
    }
    for (const id of ["U-P06", "U-P10", "U-P011", "U-T01", ""]) {
      expect(m.isHydraulicPressureGaugeId(id)).toBe(false);
    }
  });
  it("compound / vacuum gauges", () => {
    for (const id of ["U-P06", "U-P07", "U-P09", "U-P10"]) {
      expect(m.isCompoundOrVacuumGaugeId(id)).toBe(true);
    }
    for (const id of ["U-P01", "U-P100", "U-A02", null]) {
      expect(m.isCompoundOrVacuumGaugeId(id)).toBe(false);
    }
  });
});

describe("masterCapacity / masterSpan", () => {
  it("parses range text when range_max is not stored", () => {
    const [p01, p05] = mapped("M-P01", "M-P05");
    expect(m.masterCapacity(p05)).toBe(700);
    expect(m.masterSpan(p01)).toEqual({ min: -1, max: 10 });
  });
  it("prefers a stored positive range_max for capacity", () => {
    expect(m.masterCapacity({ range_max: 50, range_text: "0 to 10" })).toBe(50);
    expect(m.masterCapacity({ range_text: "" })).toBeNull();
  });
  it("falls back to stored min/max when text has no numbers", () => {
    expect(m.masterSpan({ range_text: "n/a", range_min: 2, range_max: 9 })).toEqual({ min: 2, max: 9 });
    expect(m.masterSpan({})).toEqual({ min: 0, max: null });
  });
});

describe("selectCoveringMaster", () => {
  const masters = mapped("M-P03", "M-P04", "M-P05", "M-P06");
  it("picks the smallest master that covers the range", () => {
    expect(m.selectCoveringMaster(masters, 10).map((x) => x.id)).toEqual(["M-P03"]);
    expect(m.selectCoveringMaster(masters, 35).map((x) => x.id)).toEqual(["M-P03"]);
    expect(m.selectCoveringMaster(masters, 600).map((x) => x.id)).toEqual(["M-P05"]);
  });
  it("falls back to the largest when nothing covers", () => {
    expect(m.selectCoveringMaster(masters, 5000).map((x) => x.id)).toEqual(["M-P06"]);
  });
  it("returns input unchanged for a non-numeric target or empty list", () => {
    expect(m.selectCoveringMaster(masters, "abc")).toBe(masters);
    expect(m.selectCoveringMaster([], 10)).toEqual([]);
  });
});

describe("selectDualGaugeMasters", () => {
  const masters = mapped("M-P01", "M-P02");
  it("compound span uses the vacuum master and a pressure master", () => {
    expect(m.selectDualGaugeMasters(masters, { min: -1, max: 10 }).map((x) => x.id)).toEqual([
      "M-P01",
      "M-P02",
    ]);
  });
  it("pressure-only span uses one pressure master", () => {
    expect(m.selectDualGaugeMasters(masters, { min: 0, max: 40 }).map((x) => x.id)).toEqual(["M-P02"]);
  });
  it("vacuum-only span uses only the vacuum master", () => {
    expect(m.selectDualGaugeMasters(masters, { min: -0.9, max: 0 }).map((x) => x.id)).toEqual(["M-P01"]);
  });
});

describe("parseMasterIds / dedupeIds", () => {
  it("splits on ; , & + and newlines and dedupes case-insensitively", () => {
    expect(m.parseMasterIds("M-D02; M-D16")).toEqual(["M-D02", "M-D16"]);
    expect(m.parseMasterIds("M-P01 ,m-p01 & M-P02+M-P03\nM-P04")).toEqual([
      "M-P01",
      "M-P02",
      "M-P03",
      "M-P04",
    ]);
    expect(m.parseMasterIds(null)).toEqual([]);
    expect(m.dedupeIds(["a", "A", "b"])).toEqual(["a", "b"]);
  });
});

describe("band selection", () => {
  const p01 = uucFinal["U-P01"];
  it("rowHasNumericBand", () => {
    expect(m.rowHasNumericBand(p01[0])).toBe(true);
    expect(m.rowHasNumericBand({ "Range Min": "x", "Range Max": 1 })).toBe(false);
    expect(m.rowHasNumericBand({ "Range Min": "1" })).toBe(false);
  });
  it("selectFinalRow picks the band containing the user range", () => {
    expect(m.selectFinalRow(p01, 10)["Sr. No."]).toBe(55);
    expect(m.selectFinalRow(p01, 600)["Sr. No."]).toBe(57);
    expect(m.selectFinalRow(p01, 5000)["Sr. No."]).toBe(55);
    expect(m.selectFinalRow(p01, null)["Sr. No."]).toBe(55);
    expect(m.selectFinalRow([], 10)).toBeNull();
  });
  it("rowCovering / rowsOverlappingSpan", () => {
    expect(m.rowCovering(p01, 400)["Sr. No."]).toBe(57);
    expect(m.rowCovering(p01, -5)).toBeNull();
    expect(m.rowsOverlappingSpan(p01, { min: 0, max: 400 }).map((r) => r["Sr. No."])).toEqual([55, 56, 57]);
    expect(m.rowsOverlappingSpan(p01, null)).toEqual([]);
  });
  it("contributingRows keeps both sides of a compound span", () => {
    const p06 = uucFinal["U-P06"];
    expect(m.contributingRows(p06, { min: -0.5, max: 10 }, p06[1]).length).toBe(2);
    expect(m.contributingRows(p06, { min: 1, max: 10 }, p06[1])).toEqual([p06[1]]);
  });
  it("contributingRows keeps every R-09 row", () => {
    const t01 = uucFinal["U-T01"];
    expect(m.contributingRows(t01, null, t01[0])).toEqual(t01);
  });
});

describe("authorizedEnvelope / mapCmcBands", () => {
  it("envelope spans all numeric bands", () => {
    expect(m.authorizedEnvelope(uucFinal["U-P01"])).toEqual({
      authorized_range_min: 0,
      authorized_range_max: 1000,
    });
    expect(m.authorizedEnvelope([])).toEqual({ authorized_range_min: null, authorized_range_max: null });
  });
  it("maps CMC bands with units", () => {
    expect(m.mapCmcBands(uucFinal["U-D03"])).toEqual([
      { range_min: 0, range_max: 600, cmc: "13.5", cmc_unit: "µm" },
    ]);
    expect(m.mapCmcBands([{ "Range Min": "0", "Range Max": 1, "CMC min": " " }])).toEqual([]);
    expect(m.mapCmcBands(undefined)).toEqual([]);
  });
});

describe("mapMaster / mapUucFinal", () => {
  it("maps a master_fullnfinal row", () => {
    expect(m.mapMaster(masterRow("M-P02"))).toEqual({
      id: "M-P02",
      sr_no: 44,
      name: "Digital  Pressure Gauge",
      make: "",
      id_no: "BI/PG/89",
      cal_agency: "Samarth Calibration Laboratory CC-4074",
      range_text: "0 to 70 bar",
      range_min: 0,
      range_max: 0,
      cert_no: "DPG-01",
      cal_date: "31.03.2026",
      due_date: "30.03.2027",
      accuracy: "0.1",
      expanded_uncertainty: 0,
    });
    expect(m.mapMaster(null)).toBeNull();
  });
  it("maps a uuc_final row with mixed column spellings", () => {
    const uuc = m.mapUucFinal(uucFinal["U-D03"][0], "U-D03", { authorized_range_min: 0, authorized_range_max: 600 });
    expect(uuc).toMatchObject({
      id: "U-D03",
      description: "Digital Vernier Caliper",
      unit: "mm",
      result_used: "R-02",
      cmc_min: "13.5",
      cmc_unit: "µm",
      master_used: "M-D01; M-D07",
      range_min: "0",
      range_max: 600,
      range_text: "0-600",
      authorized_range_max: 600,
    });
  });
});

describe("applyCompoundUuc / applyThermoHygrometerUuc", () => {
  it("compound UUC joins both sides", () => {
    const rows = uucFinal["U-P06"];
    const uuc = m.applyCompoundUuc(m.mapUucFinal(rows[0], "U-P06"), rows);
    expect(uuc).toMatchObject({
      cmc_min: "0.0082 bar ; 0.4 bar",
      master_used: "M-P01 ; M-P02",
      range_min: -0.96,
      range_max: 40,
      range_text: "-0.96-40",
    });
  });
  it("thermo-hygrometer splits temperature and RH", () => {
    const rows = uucFinal["U-T01"];
    const uuc = m.applyThermoHygrometerUuc(m.mapUucFinal(rows[0], "U-T01"), rows);
    expect(uuc).toMatchObject({
      range_min: "35",
      range_max: 90,
      rh_range_min: "25",
      rh_range_max: 40,
      range_text: "35 to 90 °C  &  25 to 40 %RH",
    });
  });
});

describe("query parsing", () => {
  it("parseUserRange / parseUserSpan", () => {
    expect(m.parseUserRange({ rangeMax: "600" })).toBe(600);
    expect(m.parseUserRange({ rangeMax: "" })).toBeNull();
    expect(m.parseUserRange({ rangeMax: "abc" })).toBeNull();
    expect(m.parseUserSpan({ rangeMin: "-1", rangeMax: "10" })).toEqual({ min: -1, max: 10 });
    expect(m.parseUserSpan({ rangeMin: "x", rangeMax: "10" })).toBeNull();
  });
});
