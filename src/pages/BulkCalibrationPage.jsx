import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import saveAs from "file-saver";
import {
  Container,
  Box,
  Paper,
  Typography,
  Button,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  Stack,
  Alert,
  Grid,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Chip,
  LinearProgress,
  Tooltip,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import NoteAddOutlinedIcon from "@mui/icons-material/NoteAddOutlined";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import SpeedOutlinedIcon from "@mui/icons-material/SpeedOutlined";
import PrecisionManufacturingOutlinedIcon from "@mui/icons-material/PrecisionManufacturingOutlined";
import ScienceOutlinedIcon from "@mui/icons-material/ScienceOutlined";
import CloudDoneOutlinedIcon from "@mui/icons-material/CloudDoneOutlined";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import CompanyLookupBar from "../components/bulk/CompanyLookupBar";
import BulkRow from "../components/bulk/BulkRow";
import { stickyCellSx } from "../components/bulk/stickyColumns";
import NewCompanyDialog from "../components/bulk/NewCompanyDialog";
import NewInstrumentDialog from "../components/bulk/NewInstrumentDialog";
import NewMasterDialog from "../components/bulk/NewMasterDialog";
import { isRowEmpty } from "../utils/emptyBulkRow";
import { serializeJob, deserializeJob } from "../utils/jobSerialization";
import { useNotify } from "../context/NotifyContext";
import { useBulkEntries } from "../hooks/useBulkEntries";
import { buildBulkCertificates } from "../utils/buildBulkCertificates";
import { collectBulkRangeWarnings } from "../utils/bulkRangeWarnings";
import { incrementStringNumber } from "../utils/incrementStringNumber";
import { QA_INJECT_CATEGORIES } from "../utils/qaInjectData";
import AnimatedCount from "../components/common/AnimatedCount";
import CollapseAlert from "../components/common/CollapseAlert";

const SAVE_SHORTCUT =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "")
    ? "⌘S"
    : "Ctrl+S";
import { loadPdfRuntime } from "../pdf/pdfRuntime";

const COLUMN_HEADERS = [
  "Sr. No",
  "Description of UUC",
  "Make",
  "Location",
  "Range Min",
  "Range Max",
  "LC",
  "Accuracy",
  "Points",
  "Id No.",
  "Cal Date",
  "Due Date",
  "Result Template",
  "Matched Master",
  "Actions",
];

const PDF_RENDER_LIMIT = 4;

function runWithLimit(gate, task) {
  return new Promise((resolve, reject) => {
    const start = () => {
      gate.active += 1;
      task().then(resolve, reject).finally(() => {
        gate.active -= 1;
        const next = gate.queue.shift();
        if (next) next();
      });
    };
    if (gate.active < PDF_RENDER_LIMIT) start();
    else gate.queue.push(start);
  });
}
function hasRowKey(row) {
  return row != null && row.key != null && row.key !== "";
}

function canPreviewRow(row) {
  if (!row) return false;
  const id = String(row.uuc_id || row.instrumentId || "").trim().toUpperCase();
  return Boolean(id && id !== "U" && id !== "U-");
}

function certificateSequence(allRows, index) {
  let sequence = 0;
  for (let i = 0; i < index; i += 1) {
    if (canPreviewRow(allRows[i])) sequence += 1;
  }
  return sequence;
}

function previewHash(row, company, batch, sequence) {
  const {
    instrumentLoading,
    masterLoading,
    instrumentError,
    masterError,
    copyError,
    ...rest
  } = row;
  return JSON.stringify({
    sequence,
    company: {
      id: company?.id || "",
      name: company?.name || "",
      address: company?.address || "",
    },
    batch,
    row: {
      ...rest,
      calDate: row.calDate?.valueOf?.() ?? "",
      dueDate: row.dueDate?.valueOf?.() ?? "",
    },
  });
}

export default function BulkCalibrationPage() {
  const {
    company,
    setCompany,
    rows,
    setRows,
    patchRow,
    addElectroCustomPoint,
    removeElectroCustomPoint,
    handleInstrumentBlur,
    handleRangeBlur,
    handleReadingInputsBlur,
    handleCopyRow,
    handleCopyAbove,
    handleDeleteRow,
    handleLocationChange,
    injectQaCategory,
    batchDetails,
    setBatchDetails,
    lastSavedAt,
    restoredSession,
    startNewJob,
    dismissRestoredNotice,
  } = useBulkEntries();
  const notify = useNotify();
  const [addMenuAnchor, setAddMenuAnchor] = useState(null);
  const [jobMenuAnchor, setJobMenuAnchor] = useState(null);
  const [confirmNewJob, setConfirmNewJob] = useState(false);
  const [progress, setProgress] = useState(null);

  const [newCompanyOpen, setNewCompanyOpen] = useState(false);
  const [newInstrumentOpen, setNewInstrumentOpen] = useState(false);
  const [newMasterOpen, setNewMasterOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [warningRows, setWarningRows] = useState([]);
  const warningRowSet = useMemo(() => new Set(warningRows), [warningRows]);
  const [rangeReview, setRangeReview] = useState(null);
  const [showInjectModal, setShowInjectModal] = useState(false);
  const [submitAlert, setSubmitAlert] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [hasPreview, setHasPreview] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const previewUrlRef = useRef(null);
  const fileInputRef = useRef(null);
  const pdfCache = useRef(new Map());
  const renderJobs = useRef(new Map());
  const pdfGate = useRef({ active: 0, queue: [] });
  const activeRowRef = useRef(null);
  const rowsRef = useRef(rows);
  const companyRef = useRef(company);
  const batchRef = useRef(batchDetails);
  rowsRef.current = rows;
  companyRef.current = company;
  batchRef.current = batchDetails;

  const patchBatchDetails = (field) => (e) => {
    setBatchDetails((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const dateLabel = (value) => {
    if (value && typeof value.format === "function") return value.format("YYYY-MM-DD");
    if (value) return String(value);
    return new Date().toISOString().split("T")[0];
  };

  const handleSaveJobFile = () => {
    setJobMenuAnchor(null);
    if (rows.length === 0 || rows.every(isRowEmpty)) {
      notify("Nothing to save yet — add at least one instrument row.", "warning");
      return;
    }

    const jobData = serializeJob({ company, batchDetails, rows });

    const safeClientName = company.name
      ? company.name.replace(/[^a-zA-Z0-9]/g, "_")
      : "UnknownClient";
    const calDateRaw = dateLabel(rows[0]?.calDate);
    const safeDate = calDateRaw.replace(/[^a-zA-Z0-9]/g, "-");
    const iteration = Date.now().toString().slice(-4);
    const fileName = `${safeClientName}_${safeDate}_${iteration}.json`;

    const blob = new Blob([JSON.stringify(jobData, null, 2)], { type: "application/json" });
    saveAs(blob, fileName);
    notify(`Saved job file ${fileName}`, "success");
  };

  const saveJobRef = useRef(handleSaveJobFile);
  saveJobRef.current = handleSaveJobFile;
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "s") return;
      e.preventDefault();
      if (e.repeat) return;
      saveJobRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLoadJobFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const importedData = JSON.parse(e.target.result);
        const loaded = deserializeJob(importedData);
        setCompany(loaded.company);
        setBatchDetails(loaded.batchDetails);
        if (loaded.rows) setRows(loaded.rows);

        event.target.value = null;
        notify("Job file loaded. Check the dates before generating.", "success");
      } catch (error) {
        console.error("Failed to parse Job File:", error);
        event.target.value = null;
        notify("That file isn't a valid job file.", "error");
      }
    };
    reader.readAsText(file);
  };

  const handleBulkInject = (category) => {
    const result = injectQaCategory(category);
    if (!result?.ok) {
      notify(`Test data for ${category} coming soon.`, "info");
      return;
    }
    setShowInjectModal(false);
  };

  const renderRowInBackground = async (rowIndex) => {
    const allRows = rowsRef.current;
    const row = allRows?.[rowIndex];
    const companyNow = companyRef.current;
    const batchNow = batchRef.current;
    if (!hasRowKey(row) || !canPreviewRow(row) || !companyNow?.id || !companyNow?.name) return false;

    const sequence = certificateSequence(allRows, rowIndex);
    const hash = previewHash(row, companyNow, batchNow, sequence);
    if (pdfCache.current.get(row.key)?.hash === hash) return true;

    const inFlight = renderJobs.current.get(row.key);
    if (inFlight) {
      try {
        await inFlight;
      } catch {
        // The in-flight render already logged its own failure.
      }
      if (pdfCache.current.get(row.key)?.hash === hash) return true;
    }

    const job = (async () => {
      const shiftedBatch = {
        ...batchNow,
        startCertNo:
          incrementStringNumber(batchNow.startCertNo, sequence) || batchNow.startCertNo,
      };
      const { certificates } = await buildBulkCertificates(companyNow, [row], shiftedBatch);
      const cert = certificates[0];
      if (!cert) return;
      const { pdf, SingleCertificateDocument } = await loadPdfRuntime();
      const blob = await runWithLimit(pdfGate.current, () =>
        pdf(<SingleCertificateDocument cert={cert} />).toBlob(),
      );
      pdfCache.current.set(row.key, { hash, blob });
    })();
    renderJobs.current.set(row.key, job);
    try {
      await job;
      return pdfCache.current.get(row.key)?.hash === hash;
    } catch (error) {
      console.error(`Failed to background render row ${rowIndex}:`, error);
      return false;
    } finally {
      if (renderJobs.current.get(row.key) === job) renderJobs.current.delete(row.key);
    }
  };

  const rowFocusRef = useRef(null);
  rowFocusRef.current = (currentRowIndex) => {
    const previousRowIndex = activeRowRef.current;
    const previousRow = rowsRef.current?.[previousRowIndex];
    if (
      previousRowIndex != null &&
      previousRowIndex !== currentRowIndex &&
      (previousRow?.uuc_id || previousRow?.instrumentId)
    ) {
      renderRowInBackground(previousRowIndex).catch(() => {});
    }
    activeRowRef.current = currentRowIndex;
  };
  // Stable identity so memoised BulkRows don't re-render on every page render.
  const handleRowFocus = useCallback((index) => rowFocusRef.current(index), []);

  useEffect(() => {
    loadPdfRuntime().catch(() => {});
  }, []);

  useEffect(() => {
    if (!company?.id || !company?.name) return undefined;
    const timer = setTimeout(() => {
      rowsRef.current.forEach((row, index) => {
        if (hasRowKey(row) && canPreviewRow(row)) {
          renderRowInBackground(index).catch(() => {});
        }
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [company?.id, company?.name, rows]);

  const generateCertificates = async () => {
    setSubmitting(true);
    setSubmitAlert(null);
    try {
      if (!company?.id || !company?.name) {
        throw new Error("Fetch a company before submitting.");
      }
      const currentRows = rowsRef.current;
      const { PDFDocument } = await loadPdfRuntime();
      const merged = await PDFDocument.create();
      const skipped = [];
      const indexes = [];
      for (let i = 0; i < currentRows.length; i += 1) {
        if (hasRowKey(currentRows[i]) && canPreviewRow(currentRows[i])) indexes.push(i);
      }
      let rendered = 0;
      setProgress({ done: 0, total: indexes.length });
      await Promise.all(
        indexes.map((index) =>
          renderRowInBackground(index).finally(() => {
            rendered += 1;
            setProgress({ done: rendered, total: indexes.length });
          }),
        ),
      );
      let produced = 0;
      for (const i of indexes) {
        const row = currentRows?.[i];
        const cached = hasRowKey(row) ? pdfCache.current.get(row.key) : null;
        if (!cached?.blob) {
          skipped.push(`Row ${i + 1}: no matching master or incomplete data`);
          continue;
        }
        const partBytes = await cached.blob.arrayBuffer();
        const partDoc = await PDFDocument.load(partBytes);
        const pages = await merged.copyPages(partDoc, partDoc.getPageIndices());
        pages.forEach((page) => merged.addPage(page));
        produced += 1;
      }
      if (!produced) {
        throw new Error(skipped[0] || "No rows were complete enough to generate certificates.");
      }
      const mergedBytes = await merged.save();
      const pdfBytes = mergedBytes.buffer.slice(
        mergedBytes.byteOffset,
        mergedBytes.byteOffset + mergedBytes.byteLength,
      );
      const pdfBlob = new Blob([pdfBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(pdfBlob);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = url;
      setIsClosing(false);
      setPdfUrl(url);
      setHasPreview(true);
      if (skipped.length) {
        setSubmitAlert({
          severity: "warning",
          message: `Generated ${produced} certificate(s). Skipped: ${skipped.join("; ")}`,
        });
      } else {
        setSubmitAlert(null);
      }
    } catch (err) {
      setSubmitAlert({
        severity: "error",
        message: err.message || "Could not generate certificates",
      });
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  };

  const handleSubmit = () => {
    const review = collectBulkRangeWarnings(rows);
    if (review.warnings.length) {
      setRangeReview(review);
      return;
    }
    setWarningRows([]);
    generateCertificates();
  };

  const cancelRangeReview = () => {
    setWarningRows(rangeReview?.problemIndices || []);
    setRangeReview(null);
  };

  const proceedRangeReview = () => {
    setRangeReview(null);
    setWarningRows([]);
    generateCertificates();
  };

  const handleBackToEdit = () => {
    const url = previewUrlRef.current;
    setIsClosing(true);
    setTimeout(() => {
      setHasPreview(false);
      setTimeout(() => {
        if (previewUrlRef.current === url) {
          if (url) URL.revokeObjectURL(url);
          previewUrlRef.current = null;
          setPdfUrl(null);
        }
        setIsClosing(false);
      }, 400);
    }, 10);
  };

  const showPreview = hasPreview && !isClosing;

  const filledRows = rows.filter((row) => !isRowEmpty(row));
  const matchedCount = filledRows.filter(
    (row) => Array.isArray(row.masters) && row.masters.length > 0,
  ).length;
  const attentionCount = filledRows.filter(
    (row) => row.instrumentError || row.masterError,
  ).length;
  const readyToGenerate = Boolean(company?.id && company?.name) && filledRows.length > 0;
  const savedLabel = lastSavedAt
    ? `Autosaved ${new Date(lastSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    : null;

  return (
    <Container
      maxWidth={false}
      sx={{
        py: 2.5,
        px: { xs: 2, md: 4 },
        ...(showPreview
          ? { height: "calc(100vh - 52px)", display: "flex", flexDirection: "column" }
          : {}),
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1.5,
          mb: 2,
          flexShrink: 0,
        }}
      >
        <Box>
          <Typography variant="h5" sx={{ fontWeight: "bold" }}>
            {showPreview ? "Certificate Preview" : "Bulk Calibration Entries"}
          </Typography>
          {!showPreview && (
            <Typography variant="body2" color="text.secondary">
              Pick the customer, fill one row per instrument, then generate all certificates as one PDF.
            </Typography>
          )}
        </Box>
        {!showPreview && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
            {savedLabel && (
              <Tooltip describeChild title={`Your work is saved in this browser automatically. Use “Job file → Save” (${SAVE_SHORTCUT}) to keep a copy or move it to another computer.`}>
                <Chip
                  key={savedLabel}
                  className="bil-fade"
                  size="small"
                  variant="outlined"
                  icon={<CloudDoneOutlinedIcon fontSize="small" />}
                  label={savedLabel}
                  tabIndex={0}
                  sx={{ color: "text.secondary" }}
                />
              </Tooltip>
            )}
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Load job file"
              ref={fileInputRef}
              style={{ display: "none" }}
              onChange={handleLoadJobFile}
            />
            <Tooltip describeChild title={`Load, save (${SAVE_SHORTCUT}) or start a new job`}>
              <Button
                variant="outlined"
                size="small"
                endIcon={<KeyboardArrowDownIcon />}
                aria-haspopup="menu"
                aria-expanded={Boolean(jobMenuAnchor)}
                onClick={(e) => setJobMenuAnchor(e.currentTarget)}
              >
                Job file
              </Button>
            </Tooltip>
            <Menu
              anchorEl={jobMenuAnchor}
              open={Boolean(jobMenuAnchor)}
              onClose={() => setJobMenuAnchor(null)}
            >
              <MenuItem
                onClick={() => {
                  setJobMenuAnchor(null);
                  fileInputRef.current?.click();
                }}
              >
                <ListItemIcon><FolderOpenOutlinedIcon fontSize="small" /></ListItemIcon>
                <ListItemText primary="Load job file…" />
              </MenuItem>
              <MenuItem onClick={handleSaveJobFile}>
                <ListItemIcon><SaveOutlinedIcon fontSize="small" /></ListItemIcon>
                <ListItemText primary="Save job file" />
                <Typography component="kbd" variant="caption" sx={{ ml: 2, color: "text.secondary" }}>
                  {SAVE_SHORTCUT}
                </Typography>
              </MenuItem>
              <Divider />
              <MenuItem
                onClick={() => {
                  setJobMenuAnchor(null);
                  setConfirmNewJob(true);
                }}
              >
                <ListItemIcon><NoteAddOutlinedIcon fontSize="small" /></ListItemIcon>
                <ListItemText primary="Start new job" secondary="Clears the current rows" />
              </MenuItem>
            </Menu>
            <Button
              variant="contained"
              size="small"
              startIcon={<AddIcon />}
              endIcon={<KeyboardArrowDownIcon />}
              onClick={(e) => setAddMenuAnchor(e.currentTarget)}
            >
              Add record
            </Button>
            <Menu
              anchorEl={addMenuAnchor}
              open={Boolean(addMenuAnchor)}
              onClose={() => setAddMenuAnchor(null)}
            >
              <MenuItem
                onClick={() => {
                  setAddMenuAnchor(null);
                  setNewCompanyOpen(true);
                }}
              >
                <ListItemIcon><BusinessOutlinedIcon fontSize="small" /></ListItemIcon>
                <ListItemText primary="New company" />
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setAddMenuAnchor(null);
                  setNewInstrumentOpen(true);
                }}
              >
                <ListItemIcon><SpeedOutlinedIcon fontSize="small" /></ListItemIcon>
                <ListItemText primary="New UUC instrument" />
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setAddMenuAnchor(null);
                  setNewMasterOpen(true);
                }}
              >
                <ListItemIcon><PrecisionManufacturingOutlinedIcon fontSize="small" /></ListItemIcon>
                <ListItemText primary="New master equipment" />
              </MenuItem>
            </Menu>
            {import.meta.env.DEV && (
              <Tooltip describeChild title="Developer only — hidden in production builds">
                <Button
                  type="button"
                  variant="outlined"
                  color="error"
                  size="small"
                  startIcon={<ScienceOutlinedIcon />}
                  onClick={() => setShowInjectModal(true)}
                >
                  QA inject
                </Button>
              </Tooltip>
            )}
          </Stack>
        )}
      </Box>

      <Box sx={{ display: hasPreview && !isClosing ? "none" : "block", width: "100%" }}>
          <CollapseAlert
              open={Boolean(restoredSession)}
              severity="info"
              sx={{ mb: 2, flexWrap: { xs: "wrap", sm: "nowrap" }, "& .MuiAlert-action": { ml: { xs: 0, sm: "auto" } } }}
              action={
                <Stack direction="row" spacing={1}>
                  <Button color="inherit" size="small" onClick={dismissRestoredNotice}>
                    Keep
                  </Button>
                  <Button color="inherit" size="small" onClick={() => setConfirmNewJob(true)}>
                    Start new job
                  </Button>
                </Stack>
              }
            >
              Restored your unsaved job
              {restoredSession?.savedAt
                ? ` from ${new Date(restoredSession.savedAt).toLocaleString()}`
                : ""}
              {restoredSession?.company?.name ? ` for ${restoredSession.company.name}` : ""}.
              Check the starting Cert/ULR numbers and dates before generating.
          </CollapseAlert>
          <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
            <Typography variant="overline" color="text.secondary" sx={{ display: "block", lineHeight: 1.5, mb: 1 }}>
              1 · Customer
            </Typography>
            <CompanyLookupBar company={company} onCompanyChange={setCompany} />
            <Divider sx={{ my: 2 }} />
            <Typography variant="overline" color="text.secondary" sx={{ display: "block", lineHeight: 1.5, mb: 1 }}>
              2 · Batch details
            </Typography>
            <Grid container spacing={1.5} sx={{ mb: 2 }}>
              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <TextField
                  label="Starting Cert No."
                  placeholder="26/3864"
                  value={batchDetails.startCertNo}
                  onChange={patchBatchDetails("startCertNo")}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <TextField
                  label="Starting ULR No."
                  placeholder="CC391126000003864F"
                  value={batchDetails.startUlrNo}
                  onChange={patchBatchDetails("startUlrNo")}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <Box sx={{ display: "flex", flexDirection: "column" }}>
                  <Typography
                    component="label"
                    htmlFor="batch-date-of-issue"
                    sx={{ fontSize: 12, fontWeight: 600, color: "text.secondary", mb: 0.5 }}
                  >
                    Date of Issue
                  </Typography>
                  <TextField
                    id="batch-date-of-issue"
                    type="date"
                    value={batchDetails.dateOfIssue}
                    onChange={patchBatchDetails("dateOfIssue")}
                    size="small"
                    fullWidth
                  />
                </Box>
              </Grid>
            </Grid>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={2}
              useFlexGap
              sx={{ alignItems: { xs: "stretch", sm: "flex-end" }, flexWrap: { sm: "wrap", md: "nowrap" }, mt: 2 }}
            >
              <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 160 }}>
                <Typography
                  component="label"
                  htmlFor="batch-letter-date"
                  sx={{ fontSize: 12, fontWeight: 600, color: "text.secondary", mb: 0.5 }}
                >
                  Letter Dated
                </Typography>
                <TextField
                  id="batch-letter-date"
                  type="date"
                  value={batchDetails.letterDate}
                  onChange={patchBatchDetails("letterDate")}
                  size="small"
                  fullWidth
                />
              </Box>
              <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 160 }}>
                <Typography
                  component="label"
                  htmlFor="batch-srf-no"
                  sx={{ fontSize: 12, fontWeight: 600, color: "text.secondary", mb: 0.5 }}
                >
                  SRF No.
                </Typography>
                <TextField
                  id="batch-srf-no"
                  type="text"
                  placeholder="e.g., 26/08-213"
                  value={batchDetails.srfNo}
                  onChange={patchBatchDetails("srfNo")}
                  size="small"
                  fullWidth
                />
              </Box>
              <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 160 }}>
                <Typography
                  component="label"
                  htmlFor="batch-srf-date"
                  sx={{ fontSize: 12, fontWeight: 600, color: "text.secondary", mb: 0.5 }}
                >
                  SRF Dated
                </Typography>
                <TextField
                  id="batch-srf-date"
                  type="date"
                  value={batchDetails.srfDate}
                  onChange={patchBatchDetails("srfDate")}
                  size="small"
                  fullWidth
                />
              </Box>
            </Stack>
          </Paper>

          <Paper variant="outlined" sx={{ p: 1 }}>
            <Stack
              direction="row"
              spacing={1}
              useFlexGap
              sx={{ alignItems: "center", flexWrap: "wrap", px: 1, pt: 0.5, pb: 1 }}
            >
              <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.5, mr: 1 }}>
                3 · Instruments
              </Typography>
              <Chip
                size="small"
                label={<><AnimatedCount value={filledRows.length} /> {filledRows.length === 1 ? "entry" : "entries"}</>}
              />
              <Chip
                size="small"
                color={matchedCount && matchedCount === filledRows.length ? "success" : "default"}
                variant="outlined"
                label={<><AnimatedCount value={matchedCount} /> with master</>}
              />
              {attentionCount > 0 && (
                <Chip
                  key={`attn-${attentionCount}`}
                  className="bil-pop"
                  size="small"
                  color="warning"
                  label={<><AnimatedCount value={attentionCount} /> need attention</>}
                />
              )}
              <Box sx={{ flex: 1 }} />
              <Typography variant="caption" color="text.secondary" sx={{ display: { xs: "none", md: "block" } }}>
                Tip: <kbd>Shift</kbd>+arrow keys move between cells · <kbd>Shift</kbd>+<kbd>Enter</kbd> generates · “Copy row n?” fills a row from the one above
              </Typography>
            </Stack>
            <datalist id="location-suggestions">
              {[...new Set(rows.map((row) => row?.location).filter(Boolean))].map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
            <TableContainer sx={{ maxHeight: "calc(100vh - 220px)", minHeight: 320 }}>
              <Table
                stickyHeader
                size="small"
                sx={{ "& .MuiTableCell-root": { borderColor: "divider" } }}
              >
                <TableHead>
                  <TableRow
                    sx={{
                      "& th": {
                        fontWeight: "bold",
                        bgcolor: "#eef0f7",
                        whiteSpace: "nowrap",
                        zIndex: 3,
                      },
                      // pinned header cells sit above both the sticky header and pinned body cells
                      "& th:nth-of-type(-n+2)": { zIndex: 4 },
                    }}
                  >
                    {COLUMN_HEADERS.map((h, i) => (
                      <TableCell
                        key={h}
                        sx={
                          i === 0
                            ? { ...stickyCellSx("sr", "#eef0f7"), zIndex: 4 }
                            : i === 1
                              ? { ...stickyCellSx("desc", "#eef0f7"), zIndex: 4 }
                              : undefined
                        }
                      >
                        {h}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((row, index) => {
                    const suggestedCopyRow =
                      index > 0 && isRowEmpty(row) && !isRowEmpty(rows[index - 1])
                        ? index
                        : null;
                    return (
                      <BulkRow
                        key={row.key}
                        index={index}
                        row={row}
                        patchRow={patchRow}
                        addElectroCustomPoint={addElectroCustomPoint}
                        removeElectroCustomPoint={removeElectroCustomPoint}
                        onInstrumentBlur={handleInstrumentBlur}
                        onRangeBlur={handleRangeBlur}
                        onReadingInputsBlur={handleReadingInputsBlur}
                        onCopyRow={handleCopyRow}
                        onCopyAbove={handleCopyAbove}
                        onDeleteRow={handleDeleteRow}
                        onLocationChange={handleLocationChange}
                        onRowFocus={handleRowFocus}
                        suggestedCopyRow={suggestedCopyRow}
                        hasWarning={warningRowSet.has(index)}
                      />
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>

            <Box
              sx={{
                display: "flex",
                justifyContent: "flex-end",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 1.5,
                mt: 2,
                px: 1,
              }}
            >
              {!readyToGenerate && !submitting && (
                <Typography variant="caption" color="text.secondary">
                  {!company?.id ? "Select a customer to enable generation" : "Add at least one instrument row"}
                </Typography>
              )}
              {submitting && progress && (
                <Box className="bil-fade" sx={{ width: 220 }}>
                  <Typography variant="caption" color="text.secondary">
                    Rendering {progress.done} / {progress.total} certificates…
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={progress.total ? (progress.done / progress.total) * 100 : 0}
                  />
                </Box>
              )}
              <Tooltip describeChild title={readyToGenerate && !submitting ? "Shortcut: Shift+Enter in any row" : ""}>
                <span>
                  <Button
                    id="bulk-submit-btn"
                    variant="contained"
                    size="large"
                    startIcon={<PictureAsPdfOutlinedIcon />}
                    onClick={handleSubmit}
                    disabled={submitting || !readyToGenerate}
                  >
                    {submitting ? "Generating…" : "Generate certificates"}
                  </Button>
                </span>
              </Tooltip>
            </Box>
            <CollapseAlert
              open={Boolean(submitAlert)}
              severity={submitAlert?.severity || "info"}
              sx={{ mt: 1.5, mx: 1 }}
              onClose={() => setSubmitAlert(null)}
            >
              {submitAlert?.message}
              {submitAlert?.severity === "error" &&
                " Fix the rows marked as needing attention (or the customer), then press Generate certificates again."}
            </CollapseAlert>
          </Paper>

          <NewCompanyDialog
            open={newCompanyOpen}
            onClose={() => setNewCompanyOpen(false)}
            onCreated={(c) => setCompany(c)}
          />
          <NewInstrumentDialog
            open={newInstrumentOpen}
            onClose={() => setNewInstrumentOpen(false)}
          />
          <NewMasterDialog
            open={newMasterOpen}
            onClose={() => setNewMasterOpen(false)}
          />
          <Dialog open={confirmNewJob} onClose={() => setConfirmNewJob(false)} maxWidth="xs" fullWidth>
            <DialogTitle>Start a new job?</DialogTitle>
            <DialogContent>
              <DialogContentText>
                This clears the customer, batch details and all {filledRows.length} instrument
                row(s). Save a job file first if you want to keep them.
              </DialogContentText>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setConfirmNewJob(false)}>Cancel</Button>
              <Button
                color="error"
                variant="contained"
                onClick={() => {
                  setConfirmNewJob(false);
                  pdfCache.current.clear();
                  setWarningRows([]);
                  setSubmitAlert(null);
                  startNewJob();
                  notify("Started a new job.", "success");
                }}
              >
                Clear and start new
              </Button>
            </DialogActions>
          </Dialog>
          <Dialog open={showInjectModal} onClose={() => setShowInjectModal(false)} maxWidth="sm" fullWidth>
            <DialogTitle>QA Bulk Test Injection</DialogTitle>
            <DialogContent>
              <DialogContentText sx={{ mb: 2 }}>
                Select a category to inject 3 test cases (Full Scope, Out of Bounds, Partial Scope) for each instrument.
              </DialogContentText>
              <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.5 }}>
                {QA_INJECT_CATEGORIES.map((category) => (
                  <Button
                    key={category}
                    type="button"
                    variant="outlined"
                    onClick={() => handleBulkInject(category)}
                  >
                    {category}
                  </Button>
                ))}
              </Box>
            </DialogContent>
            <DialogActions>
              <Button type="button" onClick={() => setShowInjectModal(false)}>
                Cancel
              </Button>
            </DialogActions>
          </Dialog>
          <Dialog open={Boolean(rangeReview)} onClose={cancelRangeReview}>
            <DialogTitle>Range limits</DialogTitle>
            <DialogContent>
              <DialogContentText>
                Please review the following limits. Values outside the lab&apos;s accreditation are capped in the calibration table. The ranges you entered stay on the certificate.
              </DialogContentText>
              <Box component="ul" sx={{ mt: 1.5, mb: 0, pl: 2.5 }}>
                {(rangeReview?.warnings || []).map((warning) => (
                  <Typography component="li" variant="body2" key={warning} sx={{ mb: 0.5 }}>
                    {warning}
                  </Typography>
                ))}
              </Box>
              <DialogContentText sx={{ mt: 2 }}>
                Do you want to proceed anyway?
              </DialogContentText>
            </DialogContent>
            <DialogActions>
              <Button onClick={cancelRangeReview}>Cancel</Button>
              <Button variant="contained" autoFocus onClick={proceedRangeReview}>
                Proceed
              </Button>
            </DialogActions>
          </Dialog>
      </Box>

      {hasPreview && (
        <Box
          sx={{
            display: isClosing ? "none" : "flex",
            flexDirection: "column",
            width: "100%",
            flex: 1,
            minHeight: 0,
            gap: 2,
            overflow: "hidden",
          }}
        >
          {submitAlert && (
            <Alert severity={submitAlert.severity} sx={{ flexShrink: 0 }}>
              {submitAlert.message}
            </Alert>
          )}
          <Stack direction="row" spacing={1.5} sx={{ flexShrink: 0 }}>
            <Button variant="outlined" onClick={handleBackToEdit}>
              Back to Edit
            </Button>
            <Button
              component="a"
              href={pdfUrl}
              download="calibration-certificates.pdf"
              variant="contained"
            >
              Export as PDF
            </Button>
          </Stack>
          <iframe
            className="bil-enter"
            src={`${pdfUrl}#toolbar=0&navpanes=0`}
            type="application/pdf"
            title="Certificate Preview"
            style={{
              width: "100%",
              flex: 1,
              minHeight: 0,
              border: "1px solid rgba(0, 0, 0, 0.12)",
              borderRadius: 4,
            }}
          />
        </Box>
      )}
    </Container>
  );
}
