import dayjs from "dayjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeEmptyRow, isRowEmpty } from "./emptyBulkRow";
import { deserializeJob, filledRowCount, isJobFile, loadSavedSession, saveSession, serializeJob, sessionHasContent } from "./jobSerialization";

const READINGS = {
  ascending: [0, 2.5, 5.0012, 7.4999, 10],
  descending: [10, 7.5, 5, 2.5000001, 0],
  nested: { m1: [1.23456789, -0.0001], m2: [null, "6.70"] },
};

function filledRow(key, overrides = {}) {
  return {
    ...makeEmptyRow(key),
    instrumentId: "U-P01",
    uuc_id: "U-P01",
    descriptionOfUUC: "Digital Pressure Gauge",
    rangeMin: "0",
    rangeMax: "10",
    calDate: dayjs("2026-11-01"),
    dueDate: dayjs("2027-10-31"),
    readings: READINGS,
    instrumentLoading: true,
    masterLoading: true,
    instrumentError: "lookup failed",
    masterError: "no master",
    copyError: "bad source",
    ...overrides,
  };
}

const company = { id: "C101", name: "shre", address: "shre" };
const batchDetails = {
  startCertNo: "26/3864",
  startUlrNo: "CC391126000003864F",
  dateOfIssue: "2026-11-29",
  letterDate: "2026-11-20",
  srfNo: "SRF-1",
  srfDate: "2026-11-21",
};

// Same path as a saved job file / autosave: serialize → JSON → parse → deserialize.
const roundTrip = (job) => deserializeJob(JSON.parse(JSON.stringify(serializeJob(job))));

describe("job serialization round trip", () => {
  const rows = [filledRow(7), filledRow(3, { rangeMax: "600", readings: { only: [42.4242] } })];
  const restored = roundTrip({ company, batchDetails, rows });

  it("restores company and batch details", () => {
    expect(restored.company).toEqual(company);
    expect(restored.batchDetails).toEqual(batchDetails);
  });

  it("preserves readings exactly", () => {
    expect(restored.rows[0].readings).toEqual(READINGS);
    expect(restored.rows[1].readings).toEqual({ only: [42.4242] });
  });

  it("clears transient flags", () => {
    for (const row of restored.rows) {
      expect(row.instrumentLoading).toBe(false);
      expect(row.masterLoading).toBe(false);
      expect(row.instrumentError).toBeNull();
      expect(row.masterError).toBeNull();
      expect(row.copyError).toBeNull();
    }
  });

  it("re-keys rows by position and appends a trailing empty row", () => {
    expect(restored.rows.map((r) => r.key)).toEqual([0, 1, 2]);
    expect(isRowEmpty(restored.rows[2])).toBe(true);
    expect(restored.rows[1].rangeMax).toBe("600");
  });

  it("restores dates as dayjs values", () => {
    expect(dayjs.isDayjs(restored.rows[0].calDate)).toBe(true);
    expect(restored.rows[0].calDate.format("YYYY-MM-DD")).toBe("2026-11-01");
    expect(restored.rows[0].dueDate.format("YYYY-MM-DD")).toBe("2027-10-31");
  });

  it("does not append another empty row when the last one is already empty", () => {
    const again = roundTrip({ company, batchDetails, rows: restored.rows });
    expect(again.rows).toHaveLength(3);
  });

  it("serialized job carries no transient flags", () => {
    const job = serializeJob({ company, batchDetails, rows });
    expect(job.rows[0].instrumentError).toBeNull();
    expect(job.rows[0].calDate).toBe("2026-11-01");
  });

  it("handles a job without rows", () => {
    expect(deserializeJob({ companyId: "C108" }).rows).toBeNull();
    expect(deserializeJob({ rows: [] }).rows).toHaveLength(1);
  });
});

describe("sessionHasContent", () => {
  it("is false for an untouched session", () => {
    expect(sessionHasContent({ company: null, rows: [makeEmptyRow(0), makeEmptyRow(1)] })).toBe(false);
    expect(sessionHasContent({})).toBe(false);
  });

  it("is true with a company or any filled row", () => {
    expect(sessionHasContent({ company, rows: [] })).toBe(true);
    expect(sessionHasContent({ company: { id: "" }, rows: [makeEmptyRow(0), filledRow(1)] })).toBe(true);
  });
});

describe("isJobFile", () => {
  it("accepts a freshly serialized job", () => {
    const job = serializeJob({ company: { id: "C102" }, batchDetails: {}, rows: [filledRow(0)] });
    expect(job.format).toBe("bil-bulk-job");
    expect(isJobFile(JSON.parse(JSON.stringify(job)))).toBe(true);
  });

  it("accepts older untagged job files", () => {
    expect(isJobFile({ companyId: "C102", companyName: "X", rows: [] })).toBe(true);
  });

  it("rejects JSON that isn't a job file", () => {
    expect(isJobFile(null)).toBe(false);
    expect(isJobFile([])).toBe(false);
    expect(isJobFile({ name: "package", version: "1.0.0" })).toBe(false);
    expect(isJobFile({ rows: [] })).toBe(false);
    expect(isJobFile({ companyId: "C1", rows: "nope" })).toBe(false);
    expect(isJobFile({ companyId: "C1", rows: [1, 2] })).toBe(false);
  });
});

describe("filledRowCount", () => {
  it("counts only rows with content", () => {
    expect(filledRowCount([makeEmptyRow(0), filledRow(1), filledRow(2), makeEmptyRow(3)])).toBe(2);
    expect(filledRowCount(undefined)).toBe(0);
  });
});

describe("autosaved job ownership", () => {
  const store = new Map();
  beforeEach(() => {
    store.clear();
    globalThis.window = {
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k),
      },
    };
  });
  afterEach(() => {
    delete globalThis.window;
  });

  const job = { company: { id: "C102", name: "X", address: "" }, batchDetails: {}, rows: [] };

  it("opens a job only for the person who saved it", () => {
    saveSession(job, "user-a");
    expect(loadSavedSession("user-a")?.company.id).toBe("C102");
    expect(loadSavedSession("user-b")).toBeNull();
    // ...and the other person's job is thrown away, not kept for later
    expect(loadSavedSession("user-a")).toBeNull();
  });

  it("throws away a job saved before staff login existed", () => {
    store.set("bil.bulkSession.v1", JSON.stringify({ savedAt: "x", job: { company: job.company, rows: [] } }));
    expect(loadSavedSession("user-a")).toBeNull();
  });
});
