import dayjs from "dayjs";
import { isRowEmpty, makeEmptyRow } from "./emptyBulkRow";

// Shared by "Save/Load Job File" and the browser autosave so both round-trip
// a bulk session the same way. Readings are stored as-is (never regenerated).

export const EMPTY_BATCH_DETAILS = {
  startCertNo: "",
  startUlrNo: "",
  dateOfIssue: "",
  letterDate: "",
  srfNo: "",
  srfDate: "",
};

function dateLabel(value) {
  if (value && typeof value.format === "function") return value.format("YYYY-MM-DD");
  if (value) return String(value);
  return new Date().toISOString().split("T")[0];
}

const TRANSIENT_FLAGS = {
  instrumentLoading: false,
  masterLoading: false,
  instrumentError: null,
  masterError: null,
  copyError: null,
};

export const JOB_FILE_FORMAT = "bil-bulk-job";
export const JOB_FILE_VERSION = 1;

const LEGACY_JOB_KEYS = ["companyId", "companyName", "startingCertNo", "startingUlrNo", "letterDtd", "srfNo"];

// True only for a job file this app saved: either tagged with JOB_FILE_FORMAT,
// or the older untagged shape (company/batch keys + a rows array of objects).
export function isJobFile(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  if (!Array.isArray(data.rows)) return false;
  if (!data.rows.every((row) => row && typeof row === "object" && !Array.isArray(row))) return false;
  if (data.format === JOB_FILE_FORMAT) return true;
  return LEGACY_JOB_KEYS.some((key) => Object.prototype.hasOwnProperty.call(data, key));
}

export function serializeJob({ company, batchDetails, rows }) {
  return {
    format: JOB_FILE_FORMAT,
    version: JOB_FILE_VERSION,
    companyId: company?.id || "",
    companyName: company?.name || "",
    address: company?.address || "",
    letterDtd: batchDetails?.letterDate || "",
    srfNo: batchDetails?.srfNo || "",
    srfDtd: batchDetails?.srfDate || "",
    startingCertNo: batchDetails?.startCertNo || "",
    startingUlrNo: batchDetails?.startUlrNo || "",
    dateOfIssue: batchDetails?.dateOfIssue || "",
    rows: (rows || []).map((row) => ({
      ...row,
      calDate: dateLabel(row.calDate),
      dueDate: dateLabel(row.dueDate),
      ...TRANSIENT_FLAGS,
    })),
  };
}

export function deserializeJob(data) {
  const company = {
    id: data?.companyId || "",
    name: data?.companyName || "",
    address: data?.address || "",
  };
  const batchDetails = {
    letterDate: data?.letterDtd || "",
    srfNo: data?.srfNo || "",
    srfDate: data?.srfDtd || "",
    startCertNo: data?.startingCertNo || "",
    startUlrNo: data?.startingUlrNo || "",
    dateOfIssue: data?.dateOfIssue || "",
  };
  let rows = null;
  if (Array.isArray(data?.rows)) {
    rows = data.rows
      .filter((row) => row && typeof row === "object")
      .map((row, index) => {
        const calDate = row.calDate ? dayjs(row.calDate) : dayjs();
        const dueDate = row.dueDate ? dayjs(row.dueDate) : calDate.add(1, "year");
        return {
          ...row,
          key: index,
          calDate: calDate.isValid() ? calDate : dayjs(),
          dueDate: dueDate.isValid() ? dueDate : dayjs().add(1, "year"),
          ...TRANSIENT_FLAGS,
        };
      });
    if (rows.length === 0 || !isRowEmpty(rows[rows.length - 1])) {
      rows.push(makeEmptyRow(rows.length));
    }
  }
  return { company, batchDetails, rows };
}

const STORAGE_KEY = "bil.bulkSession.v1";

/**
 * The autosaved job belongs to whoever was signed in when it was saved (`owner`, the
 * staff member's id; null while staff login is off). A job saved by someone else, or
 * before login existed, is never opened for a different person: it is thrown away.
 */
export function loadSavedSession(owner = null) {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if ((parsed.owner ?? null) !== (owner ?? null)) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    const restored = deserializeJob(parsed.job);
    return { ...restored, savedAt: parsed.savedAt || null };
  } catch {
    return null;
  }
}

export function saveSession(job, owner = null) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ savedAt: new Date().toISOString(), owner: owner ?? null, job: serializeJob(job) }),
    );
    return true;
  } catch {
    // Storage full or unavailable — autosave is best-effort.
    return false;
  }
}

export function clearSavedSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function filledRowCount(rows) {
  return (rows || []).filter((row) => !isRowEmpty(row)).length;
}

export function sessionHasContent({ company, rows }) {
  return Boolean(company?.id) || (rows || []).some((row) => !isRowEmpty(row));
}
