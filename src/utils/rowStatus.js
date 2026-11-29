import { isRowEmpty } from "./emptyBulkRow";
import { mappedMasters } from "./mappedMasters";
import { isMasterExpired } from "./masterDue";
import { rangeMessagesForRow } from "./bulkRangeWarnings";

// Same resolution BulkRow's MasterCell uses.
export function mastersForRow(row) {
  const masters =
    Array.isArray(row?.masters) && row.masters.length
      ? row.masters
      : mappedMasters(row?.masterMatch);
  return masters.filter(Boolean);
}

export function masterLabel(master) {
  return master.id_no || master.name || master.id || "";
}

// Masters of this row whose own calibration is overdue for the row's cal date.
export function expiredMastersForRow(row) {
  return mastersForRow(row).filter((master) => isMasterExpired(master, row.calDate));
}

function hasInstrumentId(row) {
  return [row.uuc_id, row.instrumentId].some((value) => {
    const text = String(value ?? "").trim().toUpperCase();
    return text !== "" && text !== "U" && text !== "U-";
  });
}

function stripSrPrefix(message) {
  return message.replace(/^Sr\s+\d+\.\s*/, "");
}

// Overdue-master warnings for the pre-generate review (same shape as
// collectBulkRangeWarnings). Empty and test rows are skipped.
export function collectOverdueMasterWarnings(rows = []) {
  const warnings = [];
  const problemIndices = [];
  rows.forEach((row, index) => {
    if (!row || row.is_test_row || isRowEmpty(row)) return;
    const expired = expiredMastersForRow(row);
    if (!expired.length) return;
    expired.forEach((master) => {
      const label = masterLabel(master);
      warnings.push(
        `Sr ${index + 1}. Master ${label || "(unnamed)"} calibration is overdue (due ${master.due_date}).`,
      );
    });
    problemIndices.push(index);
  });
  return { warnings, problemIndices };
}

// level: "empty" | "pending" | "error" | "warning" | "ready"
export function rowStatus(row) {
  if (isRowEmpty(row)) return { level: "empty", messages: [] };
  if (row.instrumentLoading || row.masterLoading) {
    return { level: "pending", messages: ["Looking up instrument and master…"] };
  }

  const errors = [];
  if (row.instrumentError) errors.push(String(row.instrumentError));
  if (row.masterError) errors.push(String(row.masterError));
  const masters = mastersForRow(row);
  masters.forEach((master) => {
    if (!isMasterExpired(master, row.calDate)) return;
    errors.push(
      `Master ${masterLabel(master) || "(unnamed)"} calibration overdue (due ${master.due_date})`,
    );
  });

  const warnings = rangeMessagesForRow(row, 0).map(stripSrPrefix);

  if (errors.length) return { level: "error", messages: [...errors, ...warnings] };

  if (hasInstrumentId(row) && masters.length === 0) {
    return { level: "pending", messages: ["Waiting for master match — check the range"] };
  }

  if (warnings.length) return { level: "warning", messages: warnings };
  return { level: "ready", messages: [] };
}
