import dayjs from "dayjs";

// Master due dates arrive as "DD.MM.YYYY" (sometimes "-" or blank) from Supabase,
// or "YYYY-MM-DD" from newer rows. Display-only helper; returns null when unknown.
export function parseMasterDate(value) {
  const text = String(value ?? "").trim();
  if (!text || text === "-") return null;
  let m = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (m) {
    const d = dayjs(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
    return d.isValid() ? d : null;
  }
  m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const d = dayjs(`${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`);
    return d.isValid() ? d : null;
  }
  return null;
}

// True when the master's own calibration was already due before the UUC's
// calibration date (defaults to today).
export function isMasterExpired(master, calDate) {
  const due = parseMasterDate(master?.due_date);
  if (!due) return false;
  const ref = calDate && dayjs(calDate).isValid() ? dayjs(calDate) : dayjs();
  return due.isBefore(ref.startOf("day"));
}
