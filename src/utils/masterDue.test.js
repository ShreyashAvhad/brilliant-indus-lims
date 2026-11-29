import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { isMasterExpired, parseMasterDate } from "./masterDue";

describe("parseMasterDate", () => {
  it("parses DD.MM.YYYY", () => {
    expect(parseMasterDate("04.10.2026").format("YYYY-MM-DD")).toBe("2026-10-04");
    expect(parseMasterDate("4.1.2026").format("YYYY-MM-DD")).toBe("2026-01-04");
    expect(parseMasterDate("04/10/2026").format("YYYY-MM-DD")).toBe("2026-10-04");
  });

  it("parses ISO dates", () => {
    expect(parseMasterDate("2027-03-30").format("YYYY-MM-DD")).toBe("2027-03-30");
    expect(parseMasterDate("2027-03-30T10:00:00Z").format("YYYY-MM-DD")).toBe("2027-03-30");
  });

  it("returns null for '-', blank and unknown formats", () => {
    expect(parseMasterDate("-")).toBeNull();
    expect(parseMasterDate("")).toBeNull();
    expect(parseMasterDate("   ")).toBeNull();
    expect(parseMasterDate(null)).toBeNull();
    expect(parseMasterDate(undefined)).toBeNull();
    expect(parseMasterDate("next year")).toBeNull();
  });
});

describe("isMasterExpired", () => {
  const calDate = dayjs("2026-06-15");

  it("is expired when due before the calibration date", () => {
    expect(isMasterExpired({ due_date: "01.06.2026" }, calDate)).toBe(true);
    expect(isMasterExpired({ due_date: "2026-06-14" }, calDate)).toBe(true);
  });

  it("is not expired when due on or after the calibration date", () => {
    expect(isMasterExpired({ due_date: "15.06.2026" }, calDate)).toBe(false);
    expect(isMasterExpired({ due_date: "30.03.2027" }, calDate)).toBe(false);
  });

  it("is never expired when the due date is unknown", () => {
    expect(isMasterExpired({ due_date: "-" }, calDate)).toBe(false);
    expect(isMasterExpired({ due_date: "" }, calDate)).toBe(false);
    expect(isMasterExpired(null, calDate)).toBe(false);
  });

  it("defaults to today without a calibration date", () => {
    expect(isMasterExpired({ due_date: "01.01.2000" })).toBe(true);
    expect(isMasterExpired({ due_date: "01.01.2999" })).toBe(false);
  });
});
