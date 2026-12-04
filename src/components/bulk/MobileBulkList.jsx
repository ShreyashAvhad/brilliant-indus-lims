import React, { useMemo, useState } from "react";
import {
  Alert,
  AppBar,
  Box,
  Button,
  Dialog,
  IconButton,
  Paper,
  Slide,
  Stack,
  Table,
  TableBody,
  Toolbar,
  Typography,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import HourglassEmptyIcon from "@mui/icons-material/HourglassEmpty";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import ArrowBackIosNewIcon from "@mui/icons-material/ArrowBackIosNew";
import ArrowForwardIosIcon from "@mui/icons-material/ArrowForwardIos";
import BulkRow from "./BulkRow";
import { isRowEmpty } from "../../utils/emptyBulkRow";
import { mappedMasters } from "../../utils/mappedMasters";

const LEVEL = {
  ready: { icon: <CheckCircleIcon color="success" />, color: "success.main" },
  warning: { icon: <WarningAmberIcon color="warning" />, color: "warning.main" },
  error: { icon: <ErrorOutlineIcon color="error" />, color: "error.main" },
  pending: { icon: <HourglassEmptyIcon color="action" />, color: "divider" },
  empty: { icon: <RadioButtonUncheckedIcon color="disabled" />, color: "divider" },
};

const SlideUp = React.forwardRef(function SlideUp(props, ref) {
  return <Slide direction="up" ref={ref} {...props} />;
});

function rangeText(row) {
  const min = row.rangeMin ?? row.range_min ?? "";
  const max = row.rangeMax ?? row.range_max ?? "";
  if (min === "" && max === "") return "";
  return `${min}–${max}${row.unit ? ` ${row.unit}` : ""}`;
}

function masterText(row) {
  const masters = Array.isArray(row.masters) && row.masters.length ? row.masters : mappedMasters(row.masterMatch);
  if (row.masterLoading) return "Finding master…";
  if (masters.length) return masters.map((m) => [m.id_no, m.name].filter(Boolean).join(" · ")).join(", ");
  return row.masterError || "";
}

/**
 * Bulk entries on a phone: one card per instrument; tapping a card opens that row as a
 * full-screen form. The form is the desktop grid's own BulkRow, laid out vertically,
 * so every input, lookup and rule is exactly the same as on desktop.
 */
export default function MobileBulkList({ rows, statuses, isRowVisible, rowProps }) {
  const [openKey, setOpenKey] = useState(null);

  const filled = useMemo(
    () => rows.map((row, index) => ({ row, index })).filter(({ row }) => !isRowEmpty(row)),
    [rows],
  );
  const firstEmpty = rows.findIndex((row) => isRowEmpty(row));

  const openIndex = openKey == null ? -1 : rows.findIndex((row) => row.key === openKey);
  const openRow = openIndex >= 0 ? rows[openIndex] : null;
  // Prev/Next walk the filled rows (plus the one being added, if it's still empty).
  const steps = filled.map(({ index }) => index);
  if (openIndex >= 0 && !steps.includes(openIndex)) steps.push(openIndex);
  steps.sort((a, b) => a - b);
  const stepPos = steps.indexOf(openIndex);
  const prevIndex = stepPos > 0 ? steps[stepPos - 1] : -1;
  const nextIndex = stepPos >= 0 && stepPos < steps.length - 1 ? steps[stepPos + 1] : -1;
  const status = openIndex >= 0 ? statuses[openIndex] : null;

  const addInstrument = () => {
    if (firstEmpty >= 0) setOpenKey(rows[firstEmpty].key);
  };

  return (
    <>
      <Stack spacing={1} sx={{ px: 0.5 }}>
        {filled.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center", py: 2 }}>
            No instruments yet. Tap “Add instrument” to start.
          </Typography>
        )}
        {filled.map(({ row, index }) => {
          if (!isRowVisible(row, index)) return null;
          const level = statuses[index]?.level || "empty";
          const look = LEVEL[level] || LEVEL.empty;
          const problem = level === "warning" || level === "error" ? statuses[index]?.text : "";
          const detail = [rangeText(row), row.accuracy && `Acc ${row.accuracy}`, row.make].filter(Boolean).join(" · ");
          return (
            <Paper
              key={row.key}
              variant="outlined"
              component="button"
              type="button"
              data-bulk-row={index}
              onClick={() => setOpenKey(row.key)}
              sx={{
                p: 1.5,
                display: "flex",
                gap: 1.5,
                alignItems: "center",
                textAlign: "left",
                width: "100%",
                cursor: "pointer",
                font: "inherit",
                borderLeft: 4,
                borderLeftColor: look.color,
              }}
            >
              {look.icon}
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="subtitle2" noWrap>
                  {index + 1}. {row.descriptionOfUUC || row.uuc_id || "Instrument"}
                  {row.idNo && (
                    <Typography component="span" variant="caption" color="text.secondary"> · {row.idNo}</Typography>
                  )}
                </Typography>
                {detail && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} noWrap>
                    {detail}
                  </Typography>
                )}
                <Typography
                  variant="caption"
                  sx={{ display: "block", color: problem ? `${level === "error" ? "error" : "warning"}.dark` : "text.secondary" }}
                  noWrap
                >
                  {problem || masterText(row)}
                </Typography>
              </Box>
              <ChevronRightIcon color="action" />
            </Paper>
          );
        })}
        <Button
          fullWidth
          variant="outlined"
          size="large"
          startIcon={<AddIcon />}
          onClick={addInstrument}
          disabled={firstEmpty < 0}
          sx={{ borderStyle: "dashed", py: 1.5 }}
        >
          Add instrument
        </Button>
      </Stack>

      <Dialog fullScreen open={Boolean(openRow)} onClose={() => setOpenKey(null)} slots={{ transition: SlideUp }}>
        {openRow && (
          <>
            <AppBar position="sticky" elevation={0}>
              <Toolbar sx={{ gap: 1 }}>
                <IconButton edge="start" color="inherit" onClick={() => setOpenKey(null)} aria-label="Close">
                  <CloseIcon />
                </IconButton>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.2 }}>
                    Instrument {openIndex + 1}
                  </Typography>
                  <Typography variant="caption" sx={{ opacity: 0.85 }} noWrap component="div">
                    {openRow.descriptionOfUUC || "New instrument"}
                  </Typography>
                </Box>
                <IconButton
                  color="inherit"
                  aria-label={`Delete instrument ${openIndex + 1}`}
                  onClick={() => {
                    rowProps.onDeleteRow(openRow.key);
                    setOpenKey(null);
                  }}
                >
                  <DeleteOutlinedIcon />
                </IconButton>
              </Toolbar>
            </AppBar>

            <Box sx={{ flex: 1, overflowY: "auto", p: 2 }}>
              {openIndex > 0 && !isRowEmpty(rows[openIndex - 1]) && (
                <Button
                  fullWidth
                  variant="outlined"
                  startIcon={<ContentCopyIcon />}
                  sx={{ mb: 2 }}
                  onClick={() => rowProps.onCopyAbove(openRow.key, openIndex)}
                >
                  Copy from instrument {openIndex}
                </Button>
              )}
              {(status?.level === "warning" || status?.level === "error") && status.text && (
                <Alert severity={status.level} sx={{ mb: 2 }}>{status.text}</Alert>
              )}
              <Table size="small" sx={FORM_SX}>
                <TableBody>
                  <BulkRow
                    key={openRow.key}
                    index={openIndex}
                    row={openRow}
                    {...rowProps}
                    suggestedCopyRow={null}
                    hasWarning={false}
                    statusLevel={status?.level || ""}
                    statusText={status?.text || ""}
                  />
                </TableBody>
              </Table>
            </Box>

            <Stack direction="row" spacing={1} sx={{ p: 1.5, borderTop: 1, borderColor: "divider", bgcolor: "background.paper" }}>
              <Button
                variant="outlined"
                startIcon={<ArrowBackIosNewIcon />}
                disabled={prevIndex < 0}
                onClick={() => setOpenKey(rows[prevIndex].key)}
                sx={{ flex: 1 }}
              >
                Prev
              </Button>
              {nextIndex >= 0 ? (
                <Button
                  variant="contained"
                  endIcon={<ArrowForwardIosIcon />}
                  onClick={() => setOpenKey(rows[nextIndex].key)}
                  sx={{ flex: 1 }}
                >
                  Next
                </Button>
              ) : (
                <Button variant="contained" onClick={() => setOpenKey(null)} sx={{ flex: 1 }}>
                  Done
                </Button>
              )}
            </Stack>
          </>
        )}
      </Dialog>
    </>
  );
}

// Lay the grid row out as a vertical form: each cell becomes a labelled field.
const HALF = { display: "inline-block !important", width: "50% !important", verticalAlign: "top" };
const FORM_SX = {
  "&, & tbody, & tr": { display: "block", width: "100%" },
  "& tr": { bgcolor: "transparent !important", boxShadow: "none !important" },
  "& tr > td": {
    display: "block",
    position: "static !important",
    left: "auto !important",
    minWidth: "0 !important",
    width: "100%",
    border: 0,
    bgcolor: "transparent !important",
    px: 0,
    py: 1,
    textAlign: "left !important",
  },
  "& tr > td::before": {
    content: "attr(data-label)",
    display: "block",
    mb: 0.5,
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: "text.secondary",
  },
  "& td[data-label='#'], & td[data-label='Actions']": { display: "none" },
  "& td[data-label='Range min'], & td[data-label='Accuracy'], & td[data-label='Cal date'], & td[data-label='Sieve unit']": { ...HALF, pr: 1 },
  "& td[data-label='Range max'], & td[data-label='Points'], & td[data-label='Due date'], & td[data-label='Specified dimension']": { ...HALF, pl: 1 },
  "& td[data-label='Result template'] > *, & td[data-label='Matched master'] > *": { alignItems: "flex-start !important" },
  // 16px stops iPhones zooming into a field when it's tapped
  "& input, & .MuiSelect-select": { fontSize: 16 },
};
