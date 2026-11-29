// Pure uuc_final / master_fullnfinal helpers behind GET /api/match-master.
// No Supabase access here so they can be unit-tested against fixtures.

function firstVal(row, keys, fallback = undefined) {
  if (!row) return fallback;
  for (const key of keys) {
    if (row[key] != null && row[key] !== "") return row[key];
  }
  return fallback;
}

function isHydraulicPressureGaugeId(id) {
  return /(?:^|[^A-Z0-9])(?:U-)?P-?0(?:1|2|3|4|5|8)(?!\d)/i.test(String(id || ""));
}

function masterCapacity(master) {
  const stored = Number(master?.range_max);
  if (Number.isFinite(stored) && stored > 0) return stored;
  const nums = String(master?.range_text || "").match(/-?\d+(?:\.\d+)?/g);
  if (!nums) return null;
  const values = nums.map(Number).filter((n) => Number.isFinite(n));
  return values.length ? Math.max(...values) : null;
}

function isCompoundOrVacuumGaugeId(id) {
  return /(?:^|[^A-Z0-9])(?:U-)?P-?(?:0(?:6|7|9)|10)(?!\d)/i.test(String(id || ""));
}

function masterSpan(master) {
  const nums = String(master?.range_text || "").match(/-?\d+(?:\.\d+)?/g);
  const values = (nums || []).map(Number).filter((n) => Number.isFinite(n));
  const storedMax = Number(master?.range_max);
  const storedMin = Number(master?.range_min);
  return {
    min: values.length ? Math.min(...values) : (Number.isFinite(storedMin) ? storedMin : 0),
    max: values.length
      ? Math.max(...values)
      : (Number.isFinite(storedMax) && storedMax > 0 ? storedMax : null),
  };
}

function selectDualGaugeMasters(masters, span) {
  const min = Number(span?.min);
  const max = Number(span?.max);
  const chosen = [];
  const seen = new Set();
  const push = (master) => {
    if (!master) return;
    const key = String(master.id || master.id_no || "");
    if (!key || seen.has(key)) return;
    seen.add(key);
    chosen.push(master);
  };
  if (Number.isFinite(min) && min < 0) {
    const vacuum = masters.filter((master) => masterSpan(master).min < 0);
    const covering = vacuum.filter((master) => masterSpan(master).min <= min + 1e-9);
    const pool = (covering.length ? covering : vacuum).slice();
    pool.sort((a, b) => (
      covering.length
        ? masterSpan(b).min - masterSpan(a).min
        : masterSpan(a).min - masterSpan(b).min
    ));
    push(pool[0]);
  }
  if (Number.isFinite(max) && max > 0) {
    const pressure = masters.filter((master) => masterSpan(master).min >= 0);
    const best = selectCoveringMaster(pressure.length ? pressure : masters, max);
    push(best[0]);
  }
  return chosen.length ? chosen : masters;
}

function selectCoveringMaster(masters, rangeMax) {
  const target = Number(rangeMax);
  if (!Number.isFinite(target) || !masters.length) return masters;
  const ranked = masters
    .map((master) => ({ master, cap: masterCapacity(master) }))
    .filter((item) => item.cap != null);
  const covering = ranked.filter((item) => item.cap + 1e-9 >= target);
  const pool = covering.length ? covering : ranked;
  if (!pool.length) return masters;
  pool.sort((a, b) => (covering.length ? a.cap - b.cap : b.cap - a.cap));
  return [pool[0].master];
}

function mapMaster(row) {
  if (!row) return null;
  return {
    id: row.id,
    sr_no: row.sr_no ?? 0,
    name: firstVal(row, ["equipment_name", "name"], ""),
    make: firstVal(row, ["make", "Make", "manufacturer"], "") || "",
    id_no: row.id_no,
    cal_agency: row.cal_agency,
    range_text: firstVal(row, ["range", "range_text"], ""),
    range_min: Number(row.range_min) || 0,
    range_max: Number(row.range_max) || 0,
    cert_no: firstVal(row, ["cert_no", "model_no"], ""),
    cal_date: row.cal_date ?? "",
    due_date: row.due_date ?? "",
    accuracy: row.accuracy ?? "",
    expanded_uncertainty: Number(row.expanded_uncertainty) || 0,
  };
}

const UUC_ID_KEYS = ["uuc_id", "remark", "UUC ID"];
const RANGE_MIN_KEYS = ["range_min", "Range Min"];
const RANGE_MAX_KEYS = ["range_max", "Range Max"];
const MASTER_USED_KEYS = ["master_used", "Master Used"];
const RESULT_USED_KEYS = ["result_used", "Result Used"];
const CMC_MIN_KEYS = ["cmc_min", "CMC min"];
const CMC_MAX_KEYS = ["cmc_max", "CMC max"];
const CMC_UNIT_KEYS = ["cmc_unit", "CMC UNIT", "cmc unit"];
const UNIT_KEYS = ["unit", "Unit"];
const PARAMETER_KEYS = ["parameter", "Parameter"];
const DESCRIPTION_KEYS = ["description", "Description of UUC"];
const SR_KEYS = ["Sr. No.", "sr_no", "id"];

function parseUserRange(query) {
  const raw = firstVal(query, ["range", "rangeMax", "range_max"]);
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function rowHasNumericBand(row) {
  const minRaw = firstVal(row, RANGE_MIN_KEYS);
  const maxRaw = firstVal(row, RANGE_MAX_KEYS);
  if (minRaw == null || maxRaw == null) return false;
  const min = Number(minRaw);
  const max = Number(maxRaw);
  return Number.isFinite(min) && Number.isFinite(max);
}

function selectFinalRow(rows, userRange) {
  if (!rows.length) return null;
  const numericRows = rows.filter(rowHasNumericBand);
  if (userRange == null || numericRows.length === 0) {
    return rows[0];
  }
  return (
    numericRows.find((row) => {
      const min = Number(firstVal(row, RANGE_MIN_KEYS));
      const max = Number(firstVal(row, RANGE_MAX_KEYS));
      return userRange >= min && userRange <= max;
    }) || rows[0]
  );
}

function dedupeIds(ids) {
  const seen = new Set();
  const unique = [];
  for (const id of ids) {
    const key = id.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(id);
  }
  return unique;
}

// master_used may list several masters for one band, e.g. "M-D02; M-D16".
function parseMasterIds(masterUsed) {
  return dedupeIds(
    String(masterUsed || "")
      .split(/[;,&+\n]/)
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

function parseUserSpan(query) {
  const min = Number(firstVal(query, ["rangeMin", "range_min"]));
  const max = Number(firstVal(query, ["rangeMax", "range_max", "range"]));
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return { min, max };
}

function rowCovering(rows, value) {
  return (
    rows.filter(rowHasNumericBand).find((row) => {
      const min = Number(firstVal(row, RANGE_MIN_KEYS));
      const max = Number(firstVal(row, RANGE_MAX_KEYS));
      return value >= min && value <= max;
    }) || null
  );
}

// A compound (vacuum + pressure) UUC is stored as one uuc_final row per side,
// each naming its own master, so calibrating the full span needs both of them.
// Single-sided requests keep the existing one-band selection.
function mapCmcBands(rows) {
  return (rows || [])
    .filter(rowHasNumericBand)
    .map((row) => {
      const cmc = firstVal(row, CMC_MIN_KEYS);
      if (cmc == null || String(cmc).trim() === "") return null;
      return {
        range_min: Number(firstVal(row, RANGE_MIN_KEYS)),
        range_max: Number(firstVal(row, RANGE_MAX_KEYS)),
        cmc: String(cmc).trim(),
        cmc_unit:
          String(
            firstVal(row, CMC_UNIT_KEYS) || firstVal(row, UNIT_KEYS) || "",
          ).trim() || "",
      };
    })
    .filter(Boolean);
}

function rowsOverlappingSpan(rows, span) {
  if (!span) return [];
  return (rows || []).filter((row) => {
    if (!rowHasNumericBand(row)) return false;
    const min = Number(firstVal(row, RANGE_MIN_KEYS));
    const max = Number(firstVal(row, RANGE_MAX_KEYS));
    return max >= span.min && min <= span.max;
  });
}

function contributingRows(rows, span, selected) {
  const list = (rows || []).filter(Boolean);
  const isR09 = list.some((row) => {
    const used = String(firstVal(row, RESULT_USED_KEYS) || "")
      .trim()
      .toUpperCase();
    return used === "R-09";
  });
  if (isR09) return list.length ? list : [selected];
  // Multi-band UUCs (e.g. tachometer CMC tiers) — keep every band the
  // entered span touches so per-point uncertainty can follow Supabase.
  const overlapping = rowsOverlappingSpan(list, span);
  if (overlapping.length > 1) return overlapping;
  if (!span || !(span.min < 0 && span.max > 0)) return [selected];
  const sides = [rowCovering(rows, span.min), rowCovering(rows, span.max)];
  const unique = [...new Set(sides.filter(Boolean))];
  return unique.length ? unique : [selected];
}

function joinCmcWithUnits(rows) {
  const values = [];
  for (const row of rows) {
    const cmc = firstVal(row, CMC_MIN_KEYS);
    if (cmc == null || String(cmc).trim() === "") continue;
    const unit = firstVal(row, CMC_UNIT_KEYS) || firstVal(row, UNIT_KEYS) || "";
    const text = `${String(cmc).trim()}${unit ? ` ${String(unit).trim()}` : ""}`.trim();
    if (!values.includes(text)) values.push(text);
  }
  return values.join(" ; ");
}

function joinRowValues(rows, keys) {
  const values = [];
  for (const row of rows) {
    const value = firstVal(row, keys);
    if (value == null || String(value).trim() === "") continue;
    const text = String(value).trim();
    if (!values.includes(text)) values.push(text);
  }
  return values.join(" ; ");
}

// Compound CMC/master figures stay whole (e.g. "0.0082 ; 0.4") so the
// certificate can report every side, and the range covers the full span.
function isRhUnit(unit) {
  return /rh|humid/i.test(String(unit || ""));
}

function isTempUnit(unit) {
  const text = String(unit || "");
  if (isRhUnit(text)) return false;
  return /°\s*c|\bdeg|\bcelsius|\bc\b|temp/i.test(text);
}

function parseCombinedRangePairs(text) {
  const out = { temp: null, rh: null };
  const re =
    /(-?\d+(?:\.\d+)?)\s*(?:to|-|–)\s*(-?\d+(?:\.\d+)?)\s*(°\s*C|%?\s*RH|deg(?:ree)?s?\s*C|\bC\b)?/gi;
  let match = re.exec(String(text || ""));
  while (match) {
    const pair = { min: match[1], max: match[2] };
    const unit = match[3] || "";
    if (isRhUnit(unit)) out.rh = pair;
    else if (isTempUnit(unit) || /c/i.test(unit)) out.temp = pair;
    match = re.exec(String(text || ""));
  }
  return out;
}

function applyThermoHygrometerUuc(uuc, rows) {
  applyCompoundUuc(uuc, rows);
  let tempMin;
  let tempMax;
  let rhMin;
  let rhMax;
  for (const row of rows || []) {
    const unit = firstVal(row, UNIT_KEYS);
    const min = firstVal(row, RANGE_MIN_KEYS);
    const max = firstVal(row, RANGE_MAX_KEYS);
    if (min == null && max == null) continue;
    if (isRhUnit(unit)) {
      rhMin = min;
      rhMax = max;
    } else if (isTempUnit(unit) || !isRhUnit(unit)) {
      tempMin = min;
      tempMax = max;
    }
  }
  const combined = parseCombinedRangePairs(
    uuc.range_text || joinRowValues(rows, ["range_text", "Range Text", "Range"]),
  );
  if (combined.temp) {
    tempMin = tempMin ?? combined.temp.min;
    tempMax = tempMax ?? combined.temp.max;
  }
  if (combined.rh) {
    rhMin = rhMin ?? combined.rh.min;
    rhMax = rhMax ?? combined.rh.max;
  }
  if (tempMin != null && tempMin !== "") uuc.range_min = tempMin;
  if (tempMax != null && tempMax !== "") uuc.range_max = tempMax;
  uuc.rh_range_min = rhMin ?? uuc.rh_range_min ?? "";
  uuc.rh_range_max = rhMax ?? uuc.rh_range_max ?? "";
  uuc.range_text = `${uuc.range_min ?? ""} to ${uuc.range_max ?? ""} °C  &  ${uuc.rh_range_min || ""} to ${uuc.rh_range_max || ""} %RH`;
  return uuc;
}

function applyCompoundUuc(uuc, rows) {
  const mins = rows
    .map((row) => Number(firstVal(row, RANGE_MIN_KEYS)))
    .filter((n) => Number.isFinite(n));
  const maxs = rows
    .map((row) => Number(firstVal(row, RANGE_MAX_KEYS)))
    .filter((n) => Number.isFinite(n));
  uuc.cmc_min = joinCmcWithUnits(rows) || joinRowValues(rows, CMC_MIN_KEYS) || uuc.cmc_min;
  uuc.cmc_max = joinRowValues(rows, CMC_MAX_KEYS) || uuc.cmc_max;
  uuc.master_used = joinRowValues(rows, MASTER_USED_KEYS) || uuc.master_used;
  if (mins.length && maxs.length) {
    const min = Math.min(...mins);
    const max = Math.max(...maxs);
    uuc.range_min = min;
    uuc.range_max = max;
    uuc.range_text = `${min}-${max}`;
  }
  return uuc;
}

function mapRangeText(row) {
  const explicit = firstVal(row, ["range_text", "Range Text", "Range"]);
  if (explicit != null && explicit !== "") return String(explicit);
  const min = firstVal(row, RANGE_MIN_KEYS);
  const max = firstVal(row, RANGE_MAX_KEYS);
  if (min == null || min === "") return "";
  if (max == null || max === "") return String(min);
  return `${min}-${max}`;
}

function authorizedEnvelope(rows) {
  let min = Infinity;
  let max = -Infinity;
  let found = false;
  for (const row of rows || []) {
    if (!rowHasNumericBand(row)) continue;
    found = true;
    min = Math.min(min, Number(firstVal(row, RANGE_MIN_KEYS)));
    max = Math.max(max, Number(firstVal(row, RANGE_MAX_KEYS)));
  }
  if (!found) {
    return { authorized_range_min: null, authorized_range_max: null };
  }
  return { authorized_range_min: min, authorized_range_max: max };
}

function mapUucFinal(row, uucId, envelope = {}) {
  return {
    id: firstVal(row, UUC_ID_KEYS, uucId),
    description: firstVal(row, DESCRIPTION_KEYS, ""),
    sub_type: "",
    parameter: firstVal(row, PARAMETER_KEYS, "") || "",
    unit: firstVal(row, UNIT_KEYS, "") || "",
    result_used: firstVal(row, RESULT_USED_KEYS, "") || "",
    cmc_min: firstVal(row, CMC_MIN_KEYS, null),
    cmc_max: firstVal(row, CMC_MAX_KEYS, null),
    cmc_unit: firstVal(row, CMC_UNIT_KEYS, "") || "",
    master_used: firstVal(row, MASTER_USED_KEYS, "") || "",
    range_min: firstVal(row, RANGE_MIN_KEYS, null),
    range_max: firstVal(row, RANGE_MAX_KEYS, null),
    rh_range_min: "",
    rh_range_max: "",
    range_text: mapRangeText(row),
    make: firstVal(row, ["make", "Make"], "") || "",
    accuracy: firstVal(row, ["accuracy", "Accuracy"], "") || "",
    resolution:
      firstVal(
        row,
        ["resolution", "Resolution", "least_count", "leastCount", "LC", "lc"],
        "",
      ) || "",
    authorized_range_min: envelope.authorized_range_min ?? null,
    authorized_range_max: envelope.authorized_range_max ?? null,
  };
}

module.exports = {
  firstVal,
  isHydraulicPressureGaugeId,
  masterCapacity,
  isCompoundOrVacuumGaugeId,
  masterSpan,
  selectDualGaugeMasters,
  selectCoveringMaster,
  mapMaster,
  UUC_ID_KEYS,
  RANGE_MIN_KEYS,
  RANGE_MAX_KEYS,
  MASTER_USED_KEYS,
  RESULT_USED_KEYS,
  CMC_MIN_KEYS,
  CMC_MAX_KEYS,
  CMC_UNIT_KEYS,
  UNIT_KEYS,
  PARAMETER_KEYS,
  DESCRIPTION_KEYS,
  SR_KEYS,
  parseUserRange,
  rowHasNumericBand,
  selectFinalRow,
  dedupeIds,
  parseMasterIds,
  parseUserSpan,
  rowCovering,
  mapCmcBands,
  rowsOverlappingSpan,
  contributingRows,
  joinCmcWithUnits,
  joinRowValues,
  isRhUnit,
  isTempUnit,
  parseCombinedRangePairs,
  applyThermoHygrometerUuc,
  applyCompoundUuc,
  mapRangeText,
  authorizedEnvelope,
  mapUucFinal,
};
