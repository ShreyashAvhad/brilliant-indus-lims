import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { MASTER_FULLNFINAL_COLUMNS, toMasterFullnfinalRow } = require("./masterRow.js");
const { mapMaster } = require("./matching.js");
const liveRows = require("./__fixtures__/master_fullnfinal.json");

const dialogBody = {
  name: "Digital Pressure Gauge",
  id_no: "BI/PG/71",
  cal_agency: "NISHITRONICS CC-2294",
  range_text: "0 to 70 bar",
  range_min: 0,
  range_max: 70,
  cert_no: "DPG-02",
  cal_date: "01.11.2026",
  due_date: "31.10.2027",
  expanded_uncertainty: 0.05,
};

describe("toMasterFullnfinalRow", () => {
  const row = toMasterFullnfinalRow(dialogBody, { id: "M101", srNo: 64 });

  it("uses exactly the columns of the live master_fullnfinal table", () => {
    expect(Object.keys(row).sort()).toEqual([...MASTER_FULLNFINAL_COLUMNS].sort());
    for (const live of liveRows) {
      expect(Object.keys(live).sort()).toEqual([...MASTER_FULLNFINAL_COLUMNS].sort());
    }
  });

  it("matches the live column types", () => {
    for (const col of MASTER_FULLNFINAL_COLUMNS) {
      expect(typeof row[col], col).toBe(typeof liveRows[0][col]);
    }
  });

  it("reads back through mapMaster as the dialog's fields", () => {
    expect(mapMaster(row)).toMatchObject({
      id: "M101",
      sr_no: 64,
      name: "Digital Pressure Gauge",
      id_no: "BI/PG/71",
      cal_agency: "NISHITRONICS CC-2294",
      range_text: "0 to 70 bar",
      cert_no: "DPG-02",
      cal_date: "01.11.2026",
      due_date: "31.10.2027",
    });
  });

  it("fills unknown values with '-' like existing rows", () => {
    const sparse = toMasterFullnfinalRow(
      { name: "X", id_no: "BI/X/1", cal_agency: "A", range_text: "0 to 1 bar", cert_no: "  " },
      { id: "M102", srNo: 65 },
    );
    expect(sparse).toMatchObject({
      owned_status: "Owned",
      model_no: "-",
      type: "-",
      year: "-",
      serial_no: "-",
      accuracy: "-",
      cal_date: "-",
      due_date: "-",
    });
  });
});
