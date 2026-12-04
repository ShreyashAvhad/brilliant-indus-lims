import React, { memo, useEffect, useRef, useState } from "react";
import {
  TableRow,
  TableCell,
  TextField,
  MenuItem,
  IconButton,
  Chip,
  CircularProgress,
  Tooltip,
  Typography,
  Stack,
  Button,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import HourglassEmptyIcon from "@mui/icons-material/HourglassEmpty";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { ACCURACY_OPTIONS } from "../../utils/accuracyOptions";
import { mappedMasters } from "../../utils/mappedMasters";
import { isMasterExpired } from "../../utils/masterDue";
import { useNotify } from "../../context/NotifyContext";
import { stickyCellSx } from "./stickyColumns";
import InstrumentAutocomplete from "../InstrumentAutocomplete";
import {
  POINT_COUNT_OPTIONS,
  authorizedLimits,
  isThermoHygrometerRow,
  ELECTRO_RANGE_FIELDS,
  eTechBaseConfig,
  eTechUnitsForParameter,
  electroTemplateCode,
  electroInstrumentKind,
  dedicatedElectroParameter,
  dedicatedElectroDescription,
  LOW_OHM_PARAMETER,
  LOW_OHM_UNITS,
  preserveManualElectroCustomPoints,
  isR12Row,
  isR14Row,
  isR15Row,
  R12_UNITS,
  matchesR14UucId,
  matchesR15UucId,
  r14UnitDefaults,
  r14UnitsForRow,
  limitsForRow,
  normalizePointCount,
  isRodRow,
  isD22Row,
  isD19Row,
  isD31Row,
  isD20Row,
  isD37Row,
  sieveUnitOf,
} from "../../utils/readings";
import { resultLayout } from "../../utils/resultTable";
import {
  PRESSURE_UNITS,
  coercePressureUnit,
} from "../../utils/pressureUnits";

const cellSx = { verticalAlign: "top", p: 0.5 };


function formatUucId(raw) {
  let rawValue = String(raw ?? "").toUpperCase();
  if (rawValue.length > 0 && !rawValue.startsWith("U-")) {
    if (rawValue !== "U" && rawValue !== "U-") {
      rawValue = `U-${rawValue.replace(/^U-?/, "")}`;
    }
  }
  return rawValue;
}

const electroInputSx = {
  "& .MuiInputBase-input": {
    fontSize: 11,
    py: 0.15,
    height: 16,
  },
};

const electroSelectSx = {
  fontSize: 11,
  height: 20,
  maxWidth: 62,
  flexShrink: 0,
  border: "1px solid #c5c5c5",
  borderRadius: 2,
  background: "#fff",
  padding: "0 2px",
};

const COL = {
  sr: 0,
  description: 1,
  uucId: 2,
  make: 3,
  location: 4,
  range: 5,
  lc: 40,
  lcExtra: 41,
  accuracy: 42,
  points: 43,
  idNo: 44,
  calDate: 45,
  dueDate: 46,
  resultUnit: 47,
  copyFrom: 48,
};

function gridData(rowIndex, colIndex) {
  return {
    "data-bulk-grid": "1",
    "data-row": rowIndex,
    "data-col": colIndex,
  };
}

function focusGridCell(element) {
  if (!element || element.disabled || element.getAttribute("aria-disabled") === "true") {
    return false;
  }
  element.focus();
  if (typeof element.select === "function") element.select();
  return true;
}

function handleGridKeyDown(event) {
  const cell = event.target?.closest?.("[data-bulk-grid='1']");
  if (!cell) return;
  const rowIndex = Number(cell.getAttribute("data-row"));
  const colIndex = Number(cell.getAttribute("data-col"));
  if (!Number.isInteger(rowIndex) || !Number.isInteger(colIndex)) return;

  if (event.key === "Enter" && event.shiftKey) {
    event.preventDefault();
    event.stopPropagation();
    document.getElementById("bulk-submit-btn")?.click();
    return;
  }

  if (!event.shiftKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  const find = (row, col) =>
    document.querySelector(`[data-bulk-grid="1"][data-row="${row}"][data-col="${col}"]`);

  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    // Keep stepping until a cell is found so rows hidden by the "only rows
    // needing attention" filter (not rendered) are skipped.
    const stepRow = event.key === "ArrowUp" ? -1 : 1;
    for (let n = 1, nextRow = rowIndex + stepRow; n <= 1000 && nextRow >= 0; n += 1, nextRow += stepRow) {
      const target = find(nextRow, colIndex);
      if (target) {
        focusGridCell(target);
        return;
      }
    }
    return;
  }

  const step = event.key === "ArrowLeft" ? -1 : 1;
  for (let col = colIndex + step; col >= 0 && col <= 60; col += step) {
    if (focusGridCell(find(rowIndex, col))) return;
  }
}

function ElectroCustomPointPanel({ customPoints, onAdd, onRemove, rowIndex, row, patchRow }) {
  const kind = electroInstrumentKind(row || {});
  const lockedParam = dedicatedElectroParameter(row || {});
  const showParameter = !lockedParam;
  const parameters = kind === "low-resistance"
    ? [LOW_OHM_PARAMETER]
    : eTechBaseConfig
      .map((group) => group.parameter)
      .filter((parameter) => {
        if (kind === "voltmeter") return parameter.includes("VOLTAGE");
        if (kind === "ammeter") return parameter.includes("CURRENT");
        return true;
      });
  const [tempParam, setTempParam] = useState(lockedParam || parameters[0] || "DC VOLTAGE");
  const unitsFor = (parameter) => {
    if (kind === "low-resistance") return LOW_OHM_UNITS;
    if (kind === "voltmeter") return ["mV", "V", "kV"];
    if (kind === "ammeter") return ["mA", "A"];
    return eTechUnitsForParameter(parameter).filter((unit) => {
      if (!String(parameter).includes("RESISTANCE")) return true;
      return unit === "\u03A9" || unit === "k\u03A9" || unit === "M\u03A9";
    });
  };
  const units = unitsFor(lockedParam || tempParam);
  const [tempUnit, setTempUnit] = useState(units[0] || "mV");
  const [tempValue, setTempValue] = useState("");
  const [tempLc, setTempLc] = useState("");
  const unitCol = showParameter ? COL.range + 1 : COL.range;
  const valueCol = showParameter ? COL.range + 2 : COL.range + 1;
  const lcCol = showParameter ? COL.range + 3 : COL.range + 2;

  useEffect(() => {
    if (lockedParam && tempParam !== lockedParam) setTempParam(lockedParam);
    else if (!lockedParam && parameters.length && !parameters.includes(tempParam)) {
      setTempParam(parameters[0]);
    }
    const nextUnits = unitsFor(lockedParam || tempParam);
    if (nextUnits.length && !nextUnits.includes(tempUnit)) setTempUnit(nextUnits[0]);
  }, [kind, lockedParam]);

  const handleParamChange = (nextParam) => {
    setTempParam(nextParam);
    const nextUnits = unitsFor(nextParam);
    if (!nextUnits.includes(tempUnit)) setTempUnit(nextUnits[0] || "mV");
  };

  const isLowOhm = kind === "low-resistance";
  const handleAddCustomPoint = () => {
    if (
      String(tempValue).trim() === "" ||
      !Number.isFinite(Number(tempValue)) ||
      (!isLowOhm && String(tempLc).trim() === "")
    ) {
      return;
    }
    const assignedParam = lockedParam || tempParam;
    const newPoint = {
      parameter: assignedParam,
      unit: tempUnit,
      value: Number(tempValue),
      valueText: String(tempValue).trim(),
      lc: isLowOhm ? "" : String(tempLc).trim(),
    };
    const dedicatedDesc = dedicatedElectroDescription(row || {});
    if (patchRow && row?.key != null && dedicatedDesc) {
      patchRow(row.key, { descriptionOfUUC: dedicatedDesc });
    }
    onAdd?.(newPoint);
    setTempValue("");
    setTempLc("");
  };

  return (
    <Stack spacing={0.4} className="add-custom-point-container">
      <Typography variant="caption" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
        Add Range
      </Typography>
      <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
        {showParameter && (
        <select
          aria-label="Custom point parameter"
          value={tempParam}
          onChange={(e) => handleParamChange(e.target.value)}
          style={{ ...electroSelectSx, maxWidth: kind === "low-resistance" ? 210 : 150, height: 22 }}
          {...gridData(rowIndex, COL.range)}
        >
          {parameters.map((parameter) => (
            <option key={parameter} value={parameter}>
              {parameter}
            </option>
          ))}
        </select>
        )}
        <select
          aria-label="Custom point unit"
          value={tempUnit}
          onChange={(e) => setTempUnit(e.target.value)}
          style={electroSelectSx}
          {...gridData(rowIndex, unitCol)}
        >
          {units.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <input
          type="number"
          aria-label="Maximum range"
          placeholder="Max Range"
          value={tempValue}
          onChange={(e) => setTempValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleAddCustomPoint()}
          {...gridData(rowIndex, valueCol)}
          style={{
            width: 72,
            height: 22,
            fontSize: 11,
            border: "1px solid #c5c5c5",
            borderRadius: 2,
            padding: "0 4px",
          }}
        />
        {isLowOhm ? null : (
          <input
            type="number"
            aria-label="Range least count"
            placeholder="LC (e.g. 0.01)"
            value={tempLc}
            onChange={(e) => setTempLc(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleAddCustomPoint()}
            {...gridData(rowIndex, lcCol)}
            style={{
              width: 96,
              height: 22,
              fontSize: 11,
              border: "1px solid #c5c5c5",
              borderRadius: 2,
              padding: "0 4px",
            }}
          />
        )}
        <button
          type="button"
          onClick={handleAddCustomPoint}
          style={{
            height: 22,
            fontSize: 11,
            padding: "0 8px",
            cursor: "pointer",
          }}
        >
          Add
        </button>
      </div>
      {(Array.isArray(customPoints) && customPoints.length > 0) && (
        <ul
          className="mt-2 max-h-32 overflow-y-auto border border-gray-300 rounded p-1"
          style={{
            marginTop: 8,
            maxHeight: 128,
            overflowY: "auto",
            border: "1px solid #d1d5db",
            borderRadius: 4,
            padding: "2px 6px",
            listStyle: "none",
          }}
        >
          {customPoints.map((pt, idx) => (
            <li
              key={`${pt.parameter}-${pt.unit}-${pt.value}-${idx}`}
              className="text-xs text-gray-700 flex justify-between items-center py-1 border-b last:border-0"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 11,
                color: "#374151",
                padding: "3px 0",
                borderBottom: idx === customPoints.length - 1 ? "none" : "1px solid #e5e7eb",
              }}
            >
              <span>
                {`${pt.valueText || pt.value} ${pt.unit} (${pt.parameter})`}
                {isLowOhm ? "" : ` | LC: ${pt.lc || "0.001"}`}
              </span>
              <button
                type="button"
                aria-label={`Remove ${pt.value} ${pt.unit}`}
                className="text-red-500 hover:text-red-700 ml-2 font-bold px-1"
                onClick={() => onRemove?.(idx)}
                style={{
                  color: "#ef4444",
                  fontWeight: 700,
                  marginLeft: 8,
                  padding: "0 4px",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </Stack>
  );
}

function ElectroRangeStack({ row, patchRow, side, onBlur, rowIndex }) {
  const base = side === "min" ? COL.range : COL.range + ELECTRO_RANGE_FIELDS.length * 2;
  return (
    <Stack spacing={0.15}>
      {ELECTRO_RANGE_FIELDS.map((field, fieldIndex) => {
        const key = side === "min" ? field.minKey : field.maxKey;
        const unitKey = side === "min" ? field.minUnitKey : field.maxUnitKey;
        const placeholder = side === "min" ? field.minPlaceholder : field.maxPlaceholder;
        const unit = row[unitKey] || field.defaultUnit;
        return (
          <div
            key={key}
            style={{ display: "flex", alignItems: "center", gap: 4 }}
          >
            <TextField
              variant="standard"
              type="number"
              placeholder={placeholder}
              value={row[key] ?? ""}
              onChange={(e) => patchRow(row.key, { [key]: e.target.value })}
              onBlur={onBlur}
              size="small"
              sx={{ ...electroInputSx, flex: 1, minWidth: 0 }}
              slotProps={{ htmlInput: {
                "aria-label": placeholder,
                ...gridData(rowIndex, base + fieldIndex * 2),
              } }}
            />
            <select
              aria-label={`${field.label} ${side} unit`}
              value={unit}
              onChange={(e) =>
                patchRow(row.key, { [unitKey]: e.target.value })
              }
              style={electroSelectSx}
              {...gridData(rowIndex, base + fieldIndex * 2 + 1)}
            >
              {field.units.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </Stack>
  );
}

const STATUS_ICONS = {
  ready: { Icon: CheckCircleOutlineIcon, color: "success.main" },
  warning: { Icon: WarningAmberIcon, color: "warning.main" },
  error: { Icon: ErrorOutlineIcon, color: "error.main" },
  pending: { Icon: HourglassEmptyIcon, color: "text.disabled" },
};

// Non-focusable on purpose: the grid navigates by data-row/data-col cells.
function RowStatusIcon({ level, text }) {
  const entry = STATUS_ICONS[level];
  if (!entry) return null;
  const label = text || (level === "ready" ? "Ready" : level);
  const { Icon, color } = entry;
  return (
    <Tooltip title={label} describeChild>
      <Icon role="img" aria-label={label} sx={{ fontSize: 16, color, display: "block", mx: "auto", mt: 0.25 }} />
    </Tooltip>
  );
}

function MasterChip({ master, index, calDate }) {
  const expired = isMasterExpired(master, calDate);
  const title = [
    master.name || master.id_no || "",
    master.due_date ? `Due ${master.due_date}` : "",
    expired ? "Calibration of this master is overdue for the selected cal date" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Tooltip describeChild title={title}>
      <Chip
        size="small"
        color={expired ? "error" : "success"}
        variant={expired ? "outlined" : "filled"}
        label={`${master.id_no || master.name || `Master ${index + 1}`}${expired ? " · overdue" : ""}`}
      />
    </Tooltip>
  );
}

function MasterCell({ row }) {
  if (row.masterLoading) return <CircularProgress size={16} />;
  const masters = Array.isArray(row.masters) && row.masters.length
    ? row.masters
    : mappedMasters(row.masterMatch);
  if (masters.length > 0) {
    return (
      <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
        {masters.map((master, index) => (
          <MasterChip
            key={master.id || master.id_no || index}
            master={master}
            index={index}
            calDate={row.calDate}
          />
        ))}
      </Stack>
    );
  }
  if (row.masterError) {
    const hint = /no master/i.test(row.masterError)
      ? "No master is mapped to this UUC for the entered range. Check the range and UUC ID, or add the mapping in uuc_final."
      : "The master lookup failed. Check that the API is running, then re-enter the range to retry.";
    return (
      <Tooltip title={hint}>
        <Chip size="small" color="warning" label={row.masterError} className="bil-pop" tabIndex={0} aria-label={`${row.masterError}. ${hint}`} />
      </Tooltip>
    );
  }
  return null;
}

function BulkRow({
  index,
  row,
  patchRow,
  addElectroCustomPoint,
  removeElectroCustomPoint,
  onInstrumentBlur,
  onRangeBlur,
  onReadingInputsBlur,
  onCopyRow,
  onCopyAbove,
  onDeleteRow,
  onLocationChange,
  onRowFocus,
  suggestedCopyRow,
  hasWarning = false,
  statusLevel = "",
  statusText = "",
}) {
  const notify = useNotify();
  const pickedIdRef = useRef("");
  const pickInstrument = (id, option) => {
    const exactValue = formatUucId(id);
    pickedIdRef.current = exactValue;
    patchRow(row.key, {
      instrumentId: exactValue,
      uuc_id: exactValue,
      ...(option?.description ? { descriptionOfUUC: option.description } : {}),
    });
    onInstrumentBlur?.(row.key, exactValue);
  };
  const stickyBg = hasWarning ? "#ffebee" : "#fff";
  const set = (field) => (e) => patchRow(row.key, { [field]: e.target.value });
  const cmcLabel = [row.cmc || row.cmc_min, row.cmc_unit].filter(Boolean).join(" ");
  const feelerInputRefs = useRef([]);
  const feelerFocusIndex = useRef(null);
  useEffect(() => {
    const focusIndex = feelerFocusIndex.current;
    if (focusIndex == null) return;
    feelerFocusIndex.current = null;
    feelerInputRefs.current[focusIndex]?.focus();
  }, [row.feeler_points, row.radius_points]);

  const handleRangeChange = (field) => (e) => {
    const value = e.target.value;
    patchRow(row.key, { [field]: value });
    if (
      !authorizedLimits(limitsForRow(row)) &&
      !row.instrumentLoading &&
      !String(row.instrumentId || "").trim() &&
      String(row.descriptionOfUUC || "").trim()
    ) {
      onInstrumentBlur(row.key);
    }
  };

  const handleRangeFieldBlur = () => () => {
    onRangeBlur(row.key);
  };

  const isR06 =
    resultLayout(row.result_used || row.uucData?.result_used) === "R-06";
  const isR07 =
    resultLayout(row.result_used || row.uucData?.result_used) === "R-07";
  const isR08 =
    resultLayout(row.result_used || row.uucData?.result_used) === "R-08";
  const isDualRange = isThermoHygrometerRow(row);
  const template = electroTemplateCode(row.template);
  const lockRangeAndLc = isR06 || isR07;
  const lockRangeInputs = lockRangeAndLc;
  const selectedPressureUnit = coercePressureUnit(row.unit);
  const pressureUnitOptions = PRESSURE_UNITS.some(
    (item) => item.value === selectedPressureUnit,
  )
    ? PRESSURE_UNITS
    : selectedPressureUnit
      ? [{ value: selectedPressureUnit, label: selectedPressureUnit }, ...PRESSURE_UNITS]
      : PRESSURE_UNITS;

  let rangeCells;
  const manualPoints = isD19Row(row)
    ? {
        field: "feeler_points",
        label: "Feeler size",
        min: "0.01",
        max: "1.00",
        step: "0.01",
        low: 0.01,
        high: 1,
        lowText: "0.01",
        highText: "1.00",
        message: "Feeler Gauge limit enforced: Readings must be between 0.01 and 1.00 mm.",
      }
    : isD31Row(row)
      ? {
          field: "radius_points",
          label: "Radius size",
          min: "0.6",
          max: "25",
          step: "any",
          low: 0.6,
          high: 25,
          lowText: "0.6",
          highText: "25",
          message: "Radius Gauge limit enforced: Readings must be between 0.6 and 25 mm.",
        }
      : null;
  if (isD37Row(row)) {
    const sieveUnit = sieveUnitOf(row);
    rangeCells = (
      <>
        <TableCell data-label="Sieve unit" sx={{ ...cellSx, minWidth: 80 }}>
          <TextField
            variant="standard"
            select
            value={sieveUnit}
            onChange={(e) => {
              patchRow(row.key, { unit: e.target.value });
            }}
            fullWidth
            size="small"
            slotProps={{
              htmlInput: { "aria-label": "Sieve unit" },
              select: { SelectDisplayProps: gridData(index, COL.range) },
            }}
          >
            <MenuItem value="mm">mm</MenuItem>
            <MenuItem value="µm">µm</MenuItem>
          </TextField>
        </TableCell>
        <TableCell data-label="Specified dimension" sx={{ ...cellSx, minWidth: 80 }}>
          <TextField
            variant="standard"
            type="number"
            placeholder="Size"
            value={row.rangeMax ?? row.range_max ?? ""}
            onChange={handleRangeChange("rangeMax")}
            onBlur={handleRangeFieldBlur("rangeMax")}
            fullWidth
            size="small"
            slotProps={{ htmlInput: {
              "aria-label": "Specified dimension",
              ...gridData(index, COL.range + 1),
            } }}
          />
        </TableCell>
      </>
    );
  } else if (manualPoints) {
    const points = Array.isArray(row[manualPoints.field]) ? row[manualPoints.field] : [];
    const savePoints = (next, focusIndex) => {
      if (focusIndex != null) feelerFocusIndex.current = focusIndex;
      patchRow(row.key, { [manualPoints.field]: next });
    };
    rangeCells = (
      <TableCell data-label="Sizes" colSpan={2} sx={{ ...cellSx, minWidth: 140 }}>
        <div>
          {points.map((val, idx) => (
            <div key={idx} style={{ display: "flex", alignItems: "center", gap: "4px", marginBottom: "4px" }}>
              <input
                type="number"
                min={manualPoints.min}
                max={manualPoints.max}
                step={manualPoints.step}
                value={val}
                aria-label={`${manualPoints.label} ${idx + 1}`}
                ref={(element) => {
                  feelerInputRefs.current[idx] = element;
                }}
                onChange={(e) => {
                  const newPoints = [...points];
                  newPoints[idx] = e.target.value;
                  savePoints(newPoints);
                }}
                onBlur={(e) => {
                  const raw = String(e.target.value ?? "").trim();
                  if (raw === "") return;
                  const num = Number(raw);
                  if (!Number.isFinite(num) || num === 0) return;
                  if (num < manualPoints.low || num > manualPoints.high) {
                    notify(manualPoints.message, "warning");
                    const newPoints = [...points];
                    newPoints[idx] = num > manualPoints.high ? manualPoints.highText : manualPoints.lowText;
                    savePoints(newPoints);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.shiftKey) return;
                  e.preventDefault();
                  const newPoints = [...points, ""];
                  savePoints(newPoints, newPoints.length - 1);
                }}
                style={{ width: "60px", padding: "2px" }}
                {...gridData(index, COL.range + idx)}
              />
              <button
                type="button"
                onClick={() => savePoints(points.filter((_, i) => i !== idx))}
                style={{ cursor: "pointer", color: "red", background: "none", border: "none", fontWeight: "bold" }}
                title="Remove reading"
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const newPoints = [...points, ""];
              savePoints(newPoints, newPoints.length - 1);
            }}
            style={{ marginTop: "4px", padding: "2px 8px" }}
          >
            + Add Reading
          </button>
        </div>
      </TableCell>
    );
  } else if (isD20Row(row)) {
    const fieldLabel = { fontSize: 10, lineHeight: 1.1, color: "#6b7280" };
    rangeCells = (
      <>
        <TableCell data-label="Range min" sx={{ ...cellSx, minWidth: 90 }}>
          <div>
            <div style={fieldLabel}>Angle</div>
            <TextField
              variant="standard"
              type="number"
              placeholder="0"
              value={row.rangeMin ?? row.range_min ?? ""}
              onChange={(e) => {
                const value = e.target.value;
                patchRow(row.key, { rangeMin: value, range_min: value });
              }}
              onBlur={handleRangeFieldBlur("rangeMin")}
              fullWidth
              size="small"
              slotProps={{ htmlInput: {
                "aria-label": "Angle range min",
                ...gridData(index, COL.range),
              } }}
            />
            <div style={{ ...fieldLabel, marginTop: 4 }}>Length</div>
            <TextField
              variant="standard"
              type="number"
              placeholder="5"
              value={row.range_min_len ?? ""}
              onChange={set("range_min_len")}
              onBlur={() => onReadingInputsBlur?.(row.key)}
              fullWidth
              size="small"
              slotProps={{ htmlInput: {
                "aria-label": "Length range min",
                ...gridData(index, COL.range + 1),
              } }}
            />
          </div>
        </TableCell>
        <TableCell data-label="Range max" sx={{ ...cellSx, minWidth: 90 }}>
          <div>
            <div style={fieldLabel}>Angle</div>
            <TextField
              variant="standard"
              type="number"
              placeholder="60"
              value={row.rangeMax ?? row.range_max ?? ""}
              onChange={(e) => {
                const value = e.target.value;
                patchRow(row.key, { rangeMax: value, range_max: value });
              }}
              onBlur={handleRangeFieldBlur("rangeMax")}
              fullWidth
              size="small"
              slotProps={{ htmlInput: {
                "aria-label": "Angle range max",
                ...gridData(index, COL.range + 2),
              } }}
            />
            <div style={{ ...fieldLabel, marginTop: 4 }}>Length</div>
            <TextField
              variant="standard"
              type="number"
              placeholder="35"
              value={row.range_max_len ?? ""}
              onChange={set("range_max_len")}
              onBlur={() => onReadingInputsBlur?.(row.key)}
              fullWidth
              size="small"
              slotProps={{ htmlInput: {
                "aria-label": "Length range max",
                ...gridData(index, COL.range + 3),
              } }}
            />
          </div>
        </TableCell>
      </>
    );
  } else if (template === "E01" || template === "E02" || template === "E03" || template === "E04" || template === "E05" || template === "E06" || template === "E07" || template === "E08") {
    rangeCells = (
      <TableCell data-label="Range"
        colSpan={2}
        className="add-custom-point-container"
        sx={{ ...cellSx, minWidth: 280 }}
      >
        <ElectroCustomPointPanel
          customPoints={preserveManualElectroCustomPoints(row.customPoints)}
          onAdd={(newPoint) => addElectroCustomPoint?.(row.key, newPoint)}
          onRemove={(pointIndex) => removeElectroCustomPoint?.(row.key, pointIndex)}
          rowIndex={index}
          row={row}
          patchRow={patchRow}
        />
      </TableCell>
    );
  } else if (
    template === "R-14" ||
    isR14Row(row) ||
    matchesR14UucId(row.uuc_id, row.instrumentId, row.descriptionOfUUC)
  ) {
    const unitDefaults = r14UnitDefaults(row);
    const r14Units = r14UnitsForRow(row);
    const minUnit = r14Units.includes(row.r14_min_unit)
      ? row.r14_min_unit
      : unitDefaults.r14_min_unit;
    const maxUnit = r14Units.includes(row.r14_max_unit)
      ? row.r14_max_unit
      : unitDefaults.r14_max_unit;
    rangeCells = (
      <>
        <TableCell data-label="Range min" sx={{ ...cellSx, minWidth: 110 }}>
          <div
            className="flex gap-1"
            style={{ display: "flex", alignItems: "center", gap: 4 }}
          >
            <TextField
              variant="standard"
              type="number"
              placeholder="Min"
              value={row.rangeMin}
              onChange={handleRangeChange("rangeMin")}
              onBlur={handleRangeFieldBlur("rangeMin")}
              size="small"
              sx={{ flex: 1, minWidth: 56 }}
              slotProps={{ htmlInput: { "aria-label": "Range Min", ...gridData(index, COL.range) } }}
            />
            <select
              aria-label="R-14 min unit"
              value={minUnit}
              onChange={(e) => patchRow(row.key, { r14_min_unit: e.target.value })}
              style={electroSelectSx}
              {...gridData(index, COL.range + 1)}
            >
              {r14Units.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </TableCell>
        <TableCell data-label="Range max" sx={{ ...cellSx, minWidth: 170 }}>
          <div
            className="flex gap-1"
            style={{ display: "flex", alignItems: "center", gap: 4 }}
          >
            <TextField
              variant="standard"
              type="number"
              placeholder="Max"
              value={row.rangeMax}
              onChange={handleRangeChange("rangeMax")}
              onBlur={handleRangeFieldBlur("rangeMax")}
              size="small"
              sx={{ flex: 1, minWidth: 48 }}
              slotProps={{ htmlInput: { "aria-label": "Range Max", ...gridData(index, COL.range + 2) } }}
            />
            <select
              aria-label="R-14 max unit"
              value={maxUnit}
              onChange={(e) => patchRow(row.key, { r14_max_unit: e.target.value })}
              style={electroSelectSx}
              {...gridData(index, COL.range + 3)}
            >
              {r14Units.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <TextField
              variant="standard"
              placeholder="@5000V DC"
              value={row.test_voltage ?? "@5000V DC"}
              onChange={set("test_voltage")}
              size="small"
              sx={{ width: 78, "& .MuiInputBase-input": { fontSize: 11 } }}
              slotProps={{ htmlInput: { "aria-label": "Test voltage", ...gridData(index, COL.range + 4) } }}
            />
          </div>
        </TableCell>
      </>
    );
  } else if (
    template === "R-15" ||
    isR15Row(row) ||
    matchesR15UucId(row.uuc_id, row.instrumentId, row.descriptionOfUUC)
  ) {
    rangeCells = (
      <>
        <TableCell data-label="Range min" sx={{ ...cellSx, minWidth: 80 }}>
          <TextField
            variant="standard"
            type="number"
            placeholder="Min"
            value={row.rangeMin}
            onChange={handleRangeChange("rangeMin")}
            onBlur={handleRangeFieldBlur("rangeMin")}
            fullWidth
            size="small"
            slotProps={{ htmlInput: { "aria-label": "Range Min", ...gridData(index, COL.range) } }}
          />
        </TableCell>
        <TableCell data-label="Range max" sx={{ ...cellSx, minWidth: 120 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <TextField
              variant="standard"
              type="number"
              placeholder="Max"
              value={row.rangeMax}
              onChange={handleRangeChange("rangeMax")}
              onBlur={handleRangeFieldBlur("rangeMax")}
              size="small"
              sx={{ flex: 1, minWidth: 48 }}
              slotProps={{ htmlInput: { "aria-label": "Range Max", ...gridData(index, COL.range + 1) } }}
            />
            <select
              aria-label="Timer unit"
              value={["sec", "min", "hrs"].includes(String(row.unit || "").toLowerCase()) ? String(row.unit).toLowerCase() : "sec"}
              onChange={(e) => patchRow(row.key, { unit: e.target.value })}
              style={electroSelectSx}
              {...gridData(index, COL.range + 2)}
            >
              <option value="sec">sec</option>
              <option value="min">min</option>
              <option value="hrs">hrs</option>
            </select>
          </div>
        </TableCell>
      </>
    );
  } else if (
    (template === "R-12" || isR12Row(row)) &&
    !matchesR14UucId(row.uuc_id, row.instrumentId, row.descriptionOfUUC) &&
    !matchesR15UucId(row.uuc_id, row.instrumentId, row.descriptionOfUUC)
  ) {
    rangeCells = (
      <>
        <TableCell data-label="Range min" sx={{ ...cellSx, minWidth: 110 }}>
          <div
            className="flex gap-1"
            style={{ display: "flex", alignItems: "center", gap: 4 }}
          >
            <TextField
              variant="standard"
              type="number"
              placeholder="Min"
              value={row.rangeMin}
              onChange={handleRangeChange("rangeMin")}
              onBlur={handleRangeFieldBlur("rangeMin")}
              size="small"
              sx={{ flex: 1, minWidth: 56 }}
              slotProps={{ htmlInput: { "aria-label": "Range Min", ...gridData(index, COL.range) } }}
            />
            <select
              aria-label="R-12 unit"
              value={row.r12_unit || "V"}
              onChange={(e) => patchRow(row.key, { r12_unit: e.target.value })}
              style={electroSelectSx}
              {...gridData(index, COL.range + 1)}
            >
              {R12_UNITS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </TableCell>
        <TableCell data-label="Range max" sx={{ ...cellSx, minWidth: 80 }}>
          <TextField
            variant="standard"
            type="number"
            placeholder="Max"
            value={row.rangeMax}
            onChange={handleRangeChange("rangeMax")}
            onBlur={handleRangeFieldBlur("rangeMax")}
            fullWidth
            size="small"
            slotProps={{ htmlInput: { "aria-label": "Range Max", ...gridData(index, COL.range + 2) } }}
          />
        </TableCell>
      </>
    );
  } else if (isRodRow(row) || isD22Row(row)) {
    const rods =
      Array.isArray(row.rods) && row.rods.length > 0
        ? row.rods
        : [{ min: row.rangeMin ?? "", max: row.rangeMax ?? "" }];
    const saveRods = (next) => {
      patchRow(row.key, {
        rods: next,
        rangeMin: next[0]?.min ?? "",
        rangeMax: next[0]?.max ?? "",
      });
    };
    const updateRod = (index, field, value) => {
      const next = rods.map((rod, i) =>
        i === index ? { ...rod, [field]: value } : rod,
      );
      saveRods(next);
    };
    rangeCells = (
      <TableCell data-label="Rods" colSpan={2} sx={{ ...cellSx, minWidth: 180 }}>
        <Stack spacing={0.5}>
          {rods.map((rod, rodIndex) => (
            <Stack key={rodIndex} direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
              <TextField
                variant="standard"
                type="number"
                placeholder="Min"
                value={rod.min ?? ""}
                onChange={(e) => updateRod(rodIndex, "min", e.target.value)}
                onBlur={handleRangeFieldBlur("rangeMin")}
                size="small"
                sx={{ width: 64 }}
                slotProps={{ htmlInput: {
                  "aria-label": `Rod ${rodIndex + 1} min`,
                  ...gridData(index, COL.range + rodIndex * 2),
                } }}
              />
              <TextField
                variant="standard"
                type="number"
                placeholder="Max"
                value={rod.max ?? ""}
                onChange={(e) => updateRod(rodIndex, "max", e.target.value)}
                onBlur={handleRangeFieldBlur("rangeMax")}
                size="small"
                sx={{ width: 64 }}
                slotProps={{ htmlInput: {
                  "aria-label": `Rod ${rodIndex + 1} max`,
                  ...gridData(index, COL.range + rodIndex * 2 + 1),
                } }}
              />
              {rodIndex > 0 ? (
                <Button
                  size="small"
                  color="error"
                  onClick={() => saveRods(rods.filter((_, i) => i !== rodIndex))}
                  sx={{ minWidth: 28, px: 0.5 }}
                >
                  −
                </Button>
              ) : null}
            </Stack>
          ))}
          <Button
            size="small"
            variant="outlined"
            onClick={() => saveRods([...rods, { min: "", max: "" }])}
            sx={{ alignSelf: "flex-start", minWidth: 32, px: 1 }}
          >
            +
          </Button>
        </Stack>
      </TableCell>
    );
  } else if (template === "R-11") {
    rangeCells = (
      <>
        <TableCell data-label="Range min"
          className="stacked-inputs-container"
          sx={{ ...cellSx, minWidth: 132 }}
        >
          <ElectroRangeStack
            row={row}
            patchRow={patchRow}
            side="min"
            rowIndex={index}
            onBlur={() => onReadingInputsBlur?.(row.key)}
          />
        </TableCell>
        <TableCell data-label="Range max"
          className="stacked-inputs-container"
          sx={{ ...cellSx, minWidth: 132 }}
        >
          <ElectroRangeStack
            row={row}
            patchRow={patchRow}
            side="max"
            rowIndex={index}
            onBlur={() => onReadingInputsBlur?.(row.key)}
          />
        </TableCell>
      </>
    );
  } else {
    rangeCells = (
      <>
        <TableCell data-label="Range min" sx={{ ...cellSx, minWidth: isDualRange ? 92 : 80 }}>
          {isDualRange ? (
            <Stack spacing={0.25}>
              <TextField
                variant="standard"
                type="number"
                placeholder="Temp Min °C"
                value={row.rangeMin}
                onChange={handleRangeChange("rangeMin")}
                onBlur={handleRangeFieldBlur("rangeMin")}
                disabled={lockRangeInputs}
                fullWidth
                size="small"
                slotProps={{ htmlInput: { "aria-label": "Temp Min °C", ...gridData(index, COL.range) } }}
              />
              <TextField
                variant="standard"
                type="number"
                placeholder="RH Min %RH"
                value={row.rhRangeMin ?? row.rh_range_min ?? ""}
                onChange={set("rhRangeMin")}
                onBlur={() => onReadingInputsBlur?.(row.key)}
                fullWidth
                size="small"
                slotProps={{ htmlInput: { "aria-label": "RH Min %RH", ...gridData(index, COL.range + 1) } }}
              />
            </Stack>
          ) : (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
              <TextField
                variant="standard"
                type="number"
                value={row.rangeMin}
                onChange={handleRangeChange("rangeMin")}
                onBlur={handleRangeFieldBlur("rangeMin")}
                disabled={lockRangeInputs}
                fullWidth
                size="small"
                sx={{ flex: 1, minWidth: 56 }}
                slotProps={{ htmlInput: { "aria-label": "Range Min", ...gridData(index, COL.range) } }}
              />
              <TextField
                variant="standard"
                select
                value={row.unit || ""}
                onChange={(e) => patchRow(row.key, { unit: e.target.value })}
                onBlur={() => {
                  onRangeBlur?.(row.key);
                  onReadingInputsBlur?.(row.key);
                }}
                size="small"
                sx={{ width: 58, flexShrink: 0 }}
                slotProps={{
                  htmlInput: { "aria-label": "Range unit" },
                  select: { displayEmpty: true },
                }}
              >
                <MenuItem value=""> </MenuItem>
                {["mm", "m", "µm", "cm", "in"]
                  .concat(row.unit && !["mm", "m", "µm", "cm", "in"].includes(row.unit) ? [row.unit] : [])
                  .map((option) => (
                    <MenuItem key={option} value={option}>
                      {option}
                    </MenuItem>
                  ))}
              </TextField>
            </Stack>
          )}
        </TableCell>
        <TableCell data-label="Range max" sx={{ ...cellSx, minWidth: isDualRange ? 92 : 80 }}>
          {isDualRange ? (
            <Stack spacing={0.25}>
              <TextField
                variant="standard"
                type="number"
                placeholder="Temp Max °C"
                value={row.rangeMax}
                onChange={handleRangeChange("rangeMax")}
                onBlur={handleRangeFieldBlur("rangeMax")}
                disabled={isR07}
                fullWidth
                size="small"
                slotProps={{ htmlInput: { "aria-label": "Temp Max °C", ...gridData(index, COL.range + 2) } }}
              />
              <TextField
                variant="standard"
                type="number"
                placeholder="RH Max %RH"
                value={row.rhRangeMax ?? row.rh_range_max ?? ""}
                onChange={set("rhRangeMax")}
                onBlur={() => onReadingInputsBlur?.(row.key)}
                fullWidth
                size="small"
                slotProps={{ htmlInput: { "aria-label": "RH Max %RH", ...gridData(index, COL.range + 3) } }}
              />
            </Stack>
          ) : (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
              <TextField
                variant="standard"
                type="number"
                value={row.rangeMax}
                onChange={handleRangeChange("rangeMax")}
                onBlur={handleRangeFieldBlur("rangeMax")}
                disabled={isR07}
                fullWidth
                size="small"
                slotProps={{ htmlInput: { "aria-label": "Range Max", ...gridData(index, COL.range + 1) } }}
              />
              {row.unit ? (
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                  {row.unit}
                </Typography>
              ) : null}
            </Stack>
          )}
        </TableCell>
      </>
    );
  }

  return (
    <TableRow
      hover
      className="bil-fade"
      data-bulk-row={index}
      style={{ animationDelay: `${Math.min(index, 12) * 18}ms` }}
      onFocus={() => onRowFocus?.(index)}
      onKeyDownCapture={handleGridKeyDown}
      sx={
        hasWarning
          ? {
              backgroundColor: "#ffebee",
              boxShadow: "inset 0 0 0 2px #d32f2f",
              "&:hover": { backgroundColor: "#ffcdd2" },
              "&:hover > td:nth-of-type(-n+2)": { bgcolor: "#ffcdd2" },
            }
          : {
              // pinned cells are opaque, so give them the row's hover tint explicitly
              "&:hover > td:nth-of-type(-n+2)": { bgcolor: "#f5f6fa" },
            }
      }
    >
      <TableCell data-label="#" sx={{ ...cellSx, ...stickyCellSx("sr", stickyBg), textAlign: "center", fontWeight: "bold" }}>
        <span
          tabIndex={-1}
          {...gridData(index, COL.sr)}
          style={{ display: "inline-block", minWidth: 16, outline: "none" }}
        >
          {index + 1}
        </span>
        <RowStatusIcon level={statusLevel} text={statusText} />
      </TableCell>

      <TableCell data-label="Instrument" sx={{ ...cellSx, ...stickyCellSx("desc", stickyBg) }}>
        <Stack spacing={1}>
          <InstrumentAutocomplete
            compact
            value={row.descriptionOfUUC || ""}
            onInputChange={(v) => patchRow(row.key, { descriptionOfUUC: v })}
            onPick={(id, option) => {
              if (option) pickInstrument(id, option);
            }}
            placeholder="Description of UUC"
            ariaLabel="Description of UUC"
            htmlInputProps={gridData(index, COL.description)}
          />
          <InstrumentAutocomplete
            compact
            value={row.instrumentId || row.uuc_id || "U-"}
            queryFrom={(v) => (/^U-?$/i.test(String(v).trim()) ? "" : v)}
            onInputChange={(v) => {
              pickedIdRef.current = "";
              const rawValue = formatUucId(v);
              patchRow(row.key, { instrumentId: rawValue, uuc_id: rawValue });
            }}
            onPick={(id, option, event) => {
              if (option) {
                pickInstrument(id, option);
                return;
              }
              // Enter on typed text: blur, which runs the lookup exactly as before.
              if (event?.target instanceof HTMLInputElement) event.target.blur();
            }}
            onBlur={(e) => {
              const exactValue = formatUucId(e.target.value);
              patchRow(row.key, { instrumentId: exactValue, uuc_id: exactValue });
              if (exactValue && exactValue !== "U-" && exactValue !== pickedIdRef.current) {
                onInstrumentBlur?.(row.key, exactValue);
              }
            }}
            placeholder="e.g. U-A01"
            ariaLabel="UUC ID"
            htmlInputProps={{
              style: { fontSize: 12, color: "#5f6672" },
              ...gridData(index, COL.uucId),
            }}
          />
        </Stack>
        {row.instrumentLoading && (
          <Typography variant="caption" color="text.secondary" className="bil-fade" sx={{ display: "block" }} role="status">
            Looking up…
          </Typography>
        )}
        {!row.instrumentLoading && row.instrumentError && (
          <Typography variant="caption" color="error" className="bil-fade" sx={{ display: "block" }} role="alert">
            {row.instrumentError}
            {/not found/i.test(row.instrumentError) ? " — type part of the name and pick a suggestion." : ""}
          </Typography>
        )}
        {!row.instrumentLoading && !row.instrumentError && row.uucSubType && (
          <Typography variant="caption" color="text.secondary">
            {row.uucSubType}
          </Typography>
        )}
      </TableCell>

      <TableCell data-label="Make" sx={{ ...cellSx, minWidth: 100 }}>
        <TextField
          variant="standard"
          value={row.make}
          onChange={set("make")}
          fullWidth
          size="small"
          slotProps={{ htmlInput: { "aria-label": "Make", ...gridData(index, COL.make) } }}
        />
      </TableCell>

      <TableCell data-label="Location" sx={{ ...cellSx, minWidth: 120 }}>
        <TextField
          variant="standard"
          placeholder="e.g. At-Site"
          value={row.location || ""}
          onChange={(e) => onLocationChange?.(index, e.target.value)}
          fullWidth
          size="small"
          slotProps={{ htmlInput: {
            "aria-label": "Location",
            list: "location-suggestions",
            ...gridData(index, COL.location),
          } }}
        />
      </TableCell>

      {rangeCells}

      <TableCell data-label="Least count" sx={{ ...cellSx, minWidth: 90 }}>
        {isD20Row(row) ? (
          <div>
            <div style={{ fontSize: 10, lineHeight: 1.1, color: "#6b7280" }}>Angle</div>
            <TextField
              variant="standard"
              type="number"
              placeholder="2"
              value={row.leastCount ?? row.lc ?? ""}
              onChange={(e) => {
                const value = e.target.value;
                patchRow(row.key, { leastCount: value, lc: value });
              }}
              onBlur={() => onReadingInputsBlur?.(row.key)}
              fullWidth
              size="small"
              slotProps={{ htmlInput: { "aria-label": "Angle least count", ...gridData(index, COL.lc) } }}
            />
            <div style={{ fontSize: 10, lineHeight: 1.1, color: "#6b7280", marginTop: 4 }}>Length</div>
            <TextField
              variant="standard"
              type="number"
              placeholder="1"
              value={row.lc_len ?? ""}
              onChange={set("lc_len")}
              onBlur={() => onReadingInputsBlur?.(row.key)}
              fullWidth
              size="small"
              slotProps={{ htmlInput: { "aria-label": "Length least count", ...gridData(index, COL.lcExtra) } }}
            />
          </div>
        ) : (
          <TextField
            variant="standard"
            placeholder="e.g. 0.01"
            value={row.leastCount ?? row.lc ?? ""}
            onChange={(e) => {
              const value = e.target.value;
              patchRow(row.key, { leastCount: value, lc: value });
            }}
            onBlur={() => onReadingInputsBlur?.(row.key)}
            disabled={lockRangeAndLc}
            fullWidth
            size="small"
            slotProps={{ htmlInput: { "aria-label": "Least count", ...gridData(index, COL.lc) } }}
          />
        )}
      </TableCell>

      <TableCell data-label="Accuracy" sx={{ ...cellSx, minWidth: 110 }}>
        <TextField
          variant="standard"
          select
          value={row.accuracy}
          onChange={set("accuracy")}
          onBlur={() => onReadingInputsBlur?.(row.key)}
          fullWidth
          size="small"
          slotProps={{ select: { SelectDisplayProps: { "aria-label": "Accuracy", ...gridData(index, COL.accuracy) } } }}
        >
          {ACCURACY_OPTIONS.map((opt) => (
            <MenuItem key={opt.value} value={opt.value}>
              {opt.value}
            </MenuItem>
          ))}
        </TextField>
      </TableCell>

      <TableCell data-label="Points" sx={{ ...cellSx, minWidth: 110 }}>
        <TextField
          variant="standard"
          select
          value={normalizePointCount(row.pointCount)}
          onChange={(e) =>
            patchRow(row.key, { pointCount: Number(e.target.value) })
          }
          fullWidth
          size="small"
          slotProps={{ select: { SelectDisplayProps: { "aria-label": "Points", ...gridData(index, COL.points) } } }}
        >
          {POINT_COUNT_OPTIONS.map((opt) => (
            <MenuItem key={opt.value} value={opt.value}>
              {opt.label}
            </MenuItem>
          ))}
        </TextField>
      </TableCell>

      <TableCell data-label="Id No." sx={{ ...cellSx, minWidth: 90 }}>
        <TextField
          variant="standard"
          value={row.idNo}
          onChange={set("idNo")}
          fullWidth
          size="small"
          slotProps={{ htmlInput: { "aria-label": "Id No.", ...gridData(index, COL.idNo) } }}
        />
      </TableCell>

      <TableCell data-label="Cal date" sx={{ ...cellSx, minWidth: 130 }}>
        <DatePicker
          value={row.calDate}
          onChange={(v) => patchRow(row.key, { calDate: v })}
          slotProps={{
            textField: {
              variant: "standard",
              size: "small",
              fullWidth: true,
              slotProps: { htmlInput: { "aria-label": "Cal date", ...gridData(index, COL.calDate) } },
            },
          }}
        />
      </TableCell>

      <TableCell data-label="Due date" sx={{ ...cellSx, minWidth: 130 }}>
        <DatePicker
          value={row.dueDate}
          onChange={(v) => patchRow(row.key, { dueDate: v })}
          slotProps={{
            textField: {
              variant: "standard",
              size: "small",
              fullWidth: true,
              slotProps: { htmlInput: { "aria-label": "Due date", ...gridData(index, COL.dueDate) } },
            },
          }}
        />
      </TableCell>

      <TableCell data-label="Result template" sx={{ ...cellSx, textAlign: "center", minWidth: 90 }}>
        {row.result_used || row.uucData?.result_used ? (
          <Stack spacing={0.5} sx={{ alignItems: "center" }}>
            <Chip
              size="small"
              variant="outlined"
              color="primary"
              label={row.result_used || row.uucData.result_used}
            />
            {cmcLabel ? (
              <Typography variant="caption" color="text.secondary">
                CMC {cmcLabel}
              </Typography>
            ) : null}
            {isR08 ? (
              <TextField
                variant="standard"
                select
                label="Unit"
                value={selectedPressureUnit}
                onChange={set("unit")}
                size="small"
                sx={{ minWidth: 88 }}
                slotProps={{ select: { SelectDisplayProps: gridData(index, COL.resultUnit) } }}
              >
                {pressureUnitOptions.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            ) : null}
          </Stack>
        ) : (
          <Typography variant="caption" color="text.secondary">—</Typography>
        )}
      </TableCell>

      <TableCell data-label="Matched master" sx={{ ...cellSx, textAlign: "center", minWidth: 70 }}>
        <MasterCell row={row} />
      </TableCell>

      <TableCell data-label="Actions" sx={{ ...cellSx, minWidth: 150 }}>
        {suggestedCopyRow != null && (
          <Chip
            size="small"
            color="info"
            variant="outlined"
            icon={<ContentCopyIcon fontSize="inherit" />}
            label={`Copy row ${suggestedCopyRow}?`}
            onClick={() => onCopyAbove(row.key, suggestedCopyRow)}
            sx={{ mb: 0.5, cursor: "pointer" }}
          />
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <TextField
            variant="standard"
            type="number"
            placeholder="Row #"
            value={row.copyFromIndex}
            onChange={set("copyFromIndex")}
            size="small"
            sx={{ width: 56 }}
            slotProps={{ htmlInput: { "aria-label": "Copy from row number", ...gridData(index, COL.copyFrom) } }}
          />
          <Tooltip title="Copy from row #">
            <IconButton size="small" aria-label={`Copy the row number entered into row ${index + 1}`} onClick={() => onCopyRow(row.key)}>
              <ContentCopyIcon fontSize="inherit" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete row">
            <IconButton size="small" color="error" aria-label={`Delete row ${index + 1}`} onClick={() => onDeleteRow(row.key)}>
              <DeleteOutlineIcon fontSize="inherit" />
            </IconButton>
          </Tooltip>
        </div>
        {row.copyError && (
          <Typography variant="caption" color="error">{row.copyError}</Typography>
        )}
      </TableCell>
    </TableRow>
  );
}

// Memoised: the bulk grid passes stable handlers, so a row only re-renders when
// its own row object, index, warning flag, status or copy suggestion changes.
export default memo(BulkRow);
