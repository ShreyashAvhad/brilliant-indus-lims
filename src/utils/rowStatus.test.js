import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { makeEmptyRow } from "./emptyBulkRow";
import { collectBulkRangeWarnings, rangeMessagesForRow } from "./bulkRangeWarnings";
import { collectOverdueMasterWarnings, rowStatus } from "./rowStatus";

const CAL = dayjs("2026-06-01");
const okMaster = { id: 1, id_no: "BI/TM/01", due_date: "21.04.2027" };
const lateMaster = { id: 2, id_no: "BI/TM/92", due_date: "21.04.2026" };

function filled(overrides = {}) {
  return {
    ...makeEmptyRow("k"),
    descriptionOfUUC: "Pressure gauge",
    instrumentId: "U-P01",
    uuc_id: "U-P01",
    calDate: CAL,
    ...overrides,
  };
}

describe("rowStatus", () => {
  it("is empty for a blank row", () => {
    expect(rowStatus(makeEmptyRow("a"))).toEqual({ level: "empty", messages: [] });
    expect(rowStatus(null).level).toBe("empty");
  });

  it("is pending while loading", () => {
    expect(rowStatus(filled({ masterLoading: true })).level).toBe("pending");
    expect(rowStatus(filled({ instrumentLoading: true })).level).toBe("pending");
  });

  it("loading wins over errors", () => {
    expect(rowStatus(filled({ instrumentLoading: true, masterError: "No master" })).level).toBe("pending");
  });

  it("reports instrument and master errors verbatim", () => {
    const status = rowStatus(
      filled({ instrumentError: "Instrument not found", masterError: "No master mapped" }),
    );
    expect(status.level).toBe("error");
    expect(status.messages).toEqual(["Instrument not found", "No master mapped"]);
  });

  it("flags an overdue master with its due date", () => {
    const status = rowStatus(filled({ masters: [okMaster, lateMaster] }));
    expect(status.level).toBe("error");
    expect(status.messages).toEqual([
      "Master BI/TM/92 calibration overdue (due 21.04.2026)",
    ]);
  });

  it("falls back to masterMatch and name/id for the label", () => {
    const status = rowStatus(
      filled({ masterMatch: { masters: [{ name: "Dead weight", id: 7, due_date: "01.01.2026" }] } }),
    );
    expect(status.level).toBe("error");
    expect(status.messages[0]).toBe("Master Dead weight calibration overdue (due 01.01.2026)");
  });

  it("judges overdue against the row's cal date", () => {
    const early = filled({ masters: [lateMaster], calDate: dayjs("2026-04-01") });
    expect(rowStatus(early).level).toBe("ready");
  });

  it("is pending when an id is entered but no master has matched", () => {
    const status = rowStatus(filled());
    expect(status.level).toBe("pending");
    expect(status.messages).toEqual(["Waiting for master match — check the range"]);
  });

  it("ignores a bare U- id for the waiting rule", () => {
    const status = rowStatus(
      filled({ instrumentId: "U-", uuc_id: "U-", descriptionOfUUC: "Something" }),
    );
    expect(status.level).toBe("ready");
  });

  it("warns when the range is outside authorized limits (no Sr prefix)", () => {
    const row = filled({ masters: [okMaster], rangeMin: "0", rangeMax: "5000", unit: "bar" });
    const status = rowStatus(row);
    expect(status.level).toBe("warning");
    expect(status.messages.length).toBeGreaterThan(0);
    status.messages.forEach((m) => expect(m).not.toMatch(/^Sr \d/));
    expect(status.messages[0]).toMatch(/exceeds accredited limits/);
  });

  it("combines error and warning messages; level is the worst", () => {
    const row = filled({
      masters: [lateMaster],
      rangeMin: "0",
      rangeMax: "5000",
      unit: "bar",
    });
    const status = rowStatus(row);
    expect(status.level).toBe("error");
    expect(status.messages[0]).toMatch(/overdue/);
    expect(status.messages.some((m) => /exceeds accredited limits/.test(m))).toBe(true);
  });

  it("is ready when matched, in range and in date", () => {
    const row = filled({ masters: [okMaster], rangeMin: "0", rangeMax: "10", unit: "bar" });
    expect(rowStatus(row)).toEqual({ level: "ready", messages: [] });
  });
});

describe("rangeMessagesForRow / collectBulkRangeWarnings", () => {
  it("keeps the Sr prefix and matches the collector output", () => {
    const rows = [
      filled({ rangeMax: "10", unit: "bar" }),
      filled({ rangeMax: "5000", unit: "bar" }),
    ];
    const direct = rangeMessagesForRow(rows[1], 1);
    expect(direct[0]).toMatch(/^Sr 2\. /);
    const collected = collectBulkRangeWarnings(rows);
    expect(collected.warnings).toEqual(direct);
    expect(collected.problemIndices).toEqual([1]);
  });

  it("returns nothing for test rows and null rows", () => {
    expect(rangeMessagesForRow(null, 0)).toEqual([]);
    expect(rangeMessagesForRow(filled({ is_test_row: true, rangeMax: "5000", unit: "bar" }), 0)).toEqual([]);
  });
});

describe("collectOverdueMasterWarnings", () => {
  it("lists overdue masters per row with Sr numbers", () => {
    const rows = [
      filled({ masters: [okMaster] }),
      filled({ masters: [lateMaster] }),
      makeEmptyRow("e"),
    ];
    expect(collectOverdueMasterWarnings(rows)).toEqual({
      warnings: ["Sr 2. Master BI/TM/92 calibration is overdue (due 21.04.2026)."],
      problemIndices: [1],
    });
  });
});
