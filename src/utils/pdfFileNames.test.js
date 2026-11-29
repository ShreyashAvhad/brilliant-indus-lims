import { describe, expect, it } from "vitest";
import { batchFileBase, certificateFileName } from "./pdfFileNames";

describe("batchFileBase", () => {
  it("builds name, date and id", () => {
    expect(
      batchFileBase({ companyName: "Brilliant Calibration LLP", companyId: "C102", date: "2026-11-29" }),
    ).toBe("BrilliantCalibrationLLP_2026-11-29_C102");
  });
  it("falls back for name, omits empty id, defaults date to today", () => {
    const out = batchFileBase({ companyName: "!!!", companyId: "", date: "" });
    expect(out).toMatch(/^Certificates_\d{4}-\d{2}-\d{2}$/);
  });
  it("sanitizes the id", () => {
    expect(batchFileBase({ companyName: "A", companyId: "c/1 02_x", date: "2026-01-02" })).toBe(
      "A_2026-01-02_c102x",
    );
  });
});

describe("certificateFileName", () => {
  it("slugs certificate and uuc ids", () => {
    expect(certificateFileName({ certificateNo: "26 /M- 1667", uucId: "U-A01" }, new Set())).toBe(
      "26-M-1667_U-A01.pdf",
    );
  });
  it("falls back when empty", () => {
    expect(certificateFileName({}, new Set())).toBe("certificate.pdf");
  });
  it("de-duplicates and records names", () => {
    const used = new Set();
    const p = { certificateNo: "1", uucId: "A" };
    expect(certificateFileName(p, used)).toBe("1_A.pdf");
    expect(certificateFileName(p, used)).toBe("1_A-2.pdf");
    expect(certificateFileName(p, used)).toBe("1_A-3.pdf");
    expect(used.size).toBe(3);
  });
});
