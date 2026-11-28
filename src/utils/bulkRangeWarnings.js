import { toBarFactor } from "./pressureUnits";
import {
  authorizedLimits,
  isD20Row,
  isD37Row,
  isRangeInputOutsideAuthorized,
  isTapeRow,
  limitsForRow,
  matchesR15UucId,
  sieveUnitOf,
  timerUnitOf,
} from "./readings";

const PRESSURE_ID_RE = /(?:^|[^A-Z0-9])(?:U-)?P-?\d/i;

function enteredNumber(value) {
  if (value == null || String(value).trim() === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function instrumentId(row) {
  return String(row.instrumentId || row.uuc_id || row.uucData?.id || "");
}

function d37AuthorizedBand(unit) {
  const isMicro = unit === "µm";
  return {
    authorized_range_min: isMicro ? 45 : 0.045,
    authorized_range_max: isMicro ? 125000 : 125,
  };
}

function tapeLimit(unit) {
  const unitLower = String(unit || "").trim().toLowerCase();
  if (unitLower === "m" || unitLower.startsWith("metre") || unitLower.startsWith("meter")) {
    return { maxLimit: 50, unitLabel: "m" };
  }
  if (unitLower === "cm") return { maxLimit: 5000, unitLabel: "cm" };
  return { maxLimit: 50000, unitLabel: "mm" };
}

function isPressureRow(row) {
  return [row.instrumentId, row.uuc_id, row.uucData?.id, row.uucData?.remark].some((value) =>
    PRESSURE_ID_RE.test(String(value || "")),
  );
}

function pushRow(warnings, problemIndices, index, messages) {
  if (!messages.length) return;
  warnings.push(...messages);
  problemIndices.push(index);
}

export function collectBulkRangeWarnings(rows = []) {
  const warnings = [];
  const problemIndices = [];

  rows.forEach((row, index) => {
    if (!row || row.is_test_row) return;
    const srNo = index + 1;
    const messages = [];
    const min = enteredNumber(row.rangeMin ?? row.range_min);
    const max = enteredNumber(row.rangeMax ?? row.range_max);
    const unit = row.unit || "";

    if (isPressureRow(row)) {
      const factor = toBarFactor(unit || "bar") || 1;
      const belowMin = min != null && min * factor < -0.96;
      const aboveMax = max != null && max * factor > 1000;
      if (belowMin || aboveMax) {
        messages.push(
          `Sr ${srNo}. Pressure gauge range exceeds accredited limits (-0.96 to 1000 bar).`,
        );
      }
    }

    if (isTapeRow(row)) {
      const { maxLimit, unitLabel } = tapeLimit(unit);
      if ((max != null && max > maxLimit) || (min != null && min < 0)) {
        messages.push(
          `Sr ${srNo}. Measuring tape range exceeds the accredited limit of ${maxLimit} ${unitLabel}.`,
        );
      }
    }

    if (isD20Row(row)) {
      const angleMin = enteredNumber(row.rangeMin ?? row.range_min);
      const angleMax = enteredNumber(row.rangeMax ?? row.range_max);
      const lenMin = enteredNumber(row.range_min_len);
      const lenMax = enteredNumber(row.range_max_len);
      const outside =
        (angleMin != null && angleMin < 0) ||
        (angleMax != null && angleMax > 60) ||
        (lenMin != null && lenMin < 3.2) ||
        (lenMax != null && lenMax > 25.4);
      if (outside) {
        messages.push(
          `Sr ${srNo}. Authorized range for this UUC: Angle (0 - 60) & Length (3.2 - 25.4).`,
        );
      }
    } else if (isD37Row(row)) {
      const points = Array.isArray(row.customPoints) && row.customPoints.length
        ? row.customPoints.map((point) => ({
          value: point.value,
          unit: sieveUnitOf({ unit: point.unit }),
        }))
        : [{ value: row.rangeMax ?? row.range_max, unit: sieveUnitOf(row) }];
      const bad = points.find((point) => {
        const band = d37AuthorizedBand(point.unit);
        const compareLimits = { ...limitsForRow(row), ...band, range_text: "" };
        return isRangeInputOutsideAuthorized(point.value, compareLimits);
      });
      if (bad) {
        const band = d37AuthorizedBand(bad.unit);
        messages.push(
          `Sr ${srNo}. Sieve size exceeds the authorized limits (${band.authorized_range_min} – ${band.authorized_range_max} ${bad.unit}).`,
        );
      }
    } else if (matchesR15UucId(row.instrumentId, row.uuc_id, row.uucData?.id)) {
      const timerUnit = timerUnitOf(row);
      const multiplier = timerUnit === "hrs" ? 3600 : timerUnit === "min" ? 60 : 1;
      const minSec = min == null ? null : min * multiplier;
      const maxSec = max == null ? null : max * multiplier;
      if ((minSec != null && minSec < 3) || (maxSec != null && maxSec > 3600)) {
        messages.push(
          `Sr ${srNo}. Range exceeds the authorized limits for this UUC (3 - 3600 sec).`,
        );
      }
    } else {
      const limits = limitsForRow(row);
      const minBad = isRangeInputOutsideAuthorized(row.rangeMin ?? row.range_min, limits);
      const maxBad = isRangeInputOutsideAuthorized(row.rangeMax ?? row.range_max, limits);
      if (minBad || maxBad) {
        const bounds = authorizedLimits(limits);
        const rangeText = bounds ? ` (${bounds.min} – ${bounds.max})` : "";
        messages.push(
          `Sr ${srNo}. Range exceeds the authorized limits for this UUC${rangeText}.`,
        );
      }
    }

    pushRow(warnings, problemIndices, index, messages);
  });

  return { warnings, problemIndices };
}
