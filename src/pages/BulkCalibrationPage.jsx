import React, { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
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
} from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { pdf } from "@react-pdf/renderer";
import { PDFDocument } from "pdf-lib";
import CompanyLookupBar from "../components/bulk/CompanyLookupBar";
import BulkRow from "../components/bulk/BulkRow";
import NewCompanyDialog from "../components/bulk/NewCompanyDialog";
import NewInstrumentDialog from "../components/bulk/NewInstrumentDialog";
import NewMasterDialog from "../components/bulk/NewMasterDialog";
import ExpandableLookupButton from "../components/bulk/ExpandableLookupButton";
import { isRowEmpty, makeEmptyRow } from "../utils/emptyBulkRow";
import { useBulkEntries } from "../hooks/useBulkEntries";
import { buildBulkCertificates } from "../utils/buildBulkCertificates";
import { collectBulkRangeWarnings } from "../utils/bulkRangeWarnings";
import { incrementStringNumber } from "../utils/incrementStringNumber";
import { QA_INJECT_CATEGORIES } from "../utils/qaInjectData";
import SingleCertificateDocument from "../pdf/BulkCertificatesDocument";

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
  } = useBulkEntries();

  const [newCompanyOpen, setNewCompanyOpen] = useState(false);
  const [newInstrumentOpen, setNewInstrumentOpen] = useState(false);
  const [newMasterOpen, setNewMasterOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [warningRows, setWarningRows] = useState([]);
  const [rangeReview, setRangeReview] = useState(null);
  const [showInjectModal, setShowInjectModal] = useState(false);
  const [submitAlert, setSubmitAlert] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [hasPreview, setHasPreview] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const previewUrlRef = useRef(null);
  const fileInputRef = useRef(null);
  const [batchDetails, setBatchDetails] = useState({
    startCertNo: "",
    startUlrNo: "",
    dateOfIssue: "",
    letterDate: "",
    srfNo: "",
    srfDate: "",
  });
  // Hard-refresh the browser (Ctrl+Shift+R) after this fix so Vite drops the broken Fast Refresh state.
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
    if (rows.length === 0) {
      window.alert("No data to save!");
      return;
    }

    const jobData = {
      companyId: company.id || "",
      companyName: company.name || "",
      address: company.address || "",
      letterDtd: batchDetails.letterDate || "",
      srfNo: batchDetails.srfNo || "",
      srfDtd: batchDetails.srfDate || "",
      startingCertNo: batchDetails.startCertNo || "",
      startingUlrNo: batchDetails.startUlrNo || "",
      dateOfIssue: batchDetails.dateOfIssue || "",
      rows: rows.map((row) => ({
        ...row,
        calDate: dateLabel(row.calDate),
        dueDate: dateLabel(row.dueDate),
        instrumentLoading: false,
        masterLoading: false,
        instrumentError: null,
        masterError: null,
        copyError: null,
      })),
    };

    const safeClientName = company.name
      ? company.name.replace(/[^a-zA-Z0-9]/g, "_")
      : "UnknownClient";
    const calDateRaw = dateLabel(rows[0]?.calDate);
    const safeDate = calDateRaw.replace(/[^a-zA-Z0-9]/g, "-");
    const iteration = Date.now().toString().slice(-4);
    const fileName = `${safeClientName}_${safeDate}_${iteration}.json`;

    const blob = new Blob([JSON.stringify(jobData, null, 2)], { type: "application/json" });
    saveAs(blob, fileName);
  };

  const handleLoadJobFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const importedData = JSON.parse(e.target.result);

        setCompany({
          id: importedData.companyId || "",
          name: importedData.companyName || "",
          address: importedData.address || "",
        });
        setBatchDetails({
          letterDate: importedData.letterDtd || "",
          srfNo: importedData.srfNo || "",
          srfDate: importedData.srfDtd || "",
          startCertNo: importedData.startingCertNo || "",
          startUlrNo: importedData.startingUlrNo || "",
          dateOfIssue: importedData.dateOfIssue || "",
        });

        if (importedData.rows && Array.isArray(importedData.rows)) {
          const loaded = importedData.rows
            .filter((row) => row && typeof row === "object")
            .map((row, index) => {
              const calDate = row.calDate ? dayjs(row.calDate) : dayjs();
              const dueDate = row.dueDate ? dayjs(row.dueDate) : calDate.add(1, "year");
              return {
                ...row,
                key: index,
                calDate: calDate.isValid() ? calDate : dayjs(),
                dueDate: dueDate.isValid() ? dueDate : dayjs().add(1, "year"),
                instrumentLoading: false,
                masterLoading: false,
                instrumentError: null,
                masterError: null,
                copyError: null,
              };
            });
          if (loaded.length === 0 || !isRowEmpty(loaded[loaded.length - 1])) {
            loaded.push(makeEmptyRow(loaded.length));
          }
          setRows(loaded);
        }

        event.target.value = null;
        window.alert("Job file loaded successfully! Check dates before generating.");
      } catch (error) {
        console.error("Failed to parse Job File:", error);
        event.target.value = null;
        window.alert("Invalid Job File format.");
      }
    };
    reader.readAsText(file);
  };

  const handleBulkInject = (category) => {
    const result = injectQaCategory(category);
    if (!result?.ok) {
      window.alert(`Test data for ${category} coming soon!`);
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

  const handleRowFocus = (currentRowIndex) => {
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
      const merged = await PDFDocument.create();
      const skipped = [];
      const indexes = [];
      for (let i = 0; i < currentRows.length; i += 1) {
        if (hasRowKey(currentRows[i]) && canPreviewRow(currentRows[i])) indexes.push(i);
      }
      await Promise.all(indexes.map((index) => renderRowInBackground(index)));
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

  return (
    <Container
      maxWidth={false}
      sx={{
        py: 3,
        px: 4,
        ...(showPreview
          ? { height: "100vh", display: "flex", flexDirection: "column" }
          : {}),
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 2,
          flexShrink: 0,
        }}
      >
        <Typography variant="h5" fontWeight="bold">
          {showPreview ? "Certificate Preview" : "Bulk Calibration Entries"}
        </Typography>
        <Button component={RouterLink} to="/" variant="outlined" size="small">
          ← Back to Certificate
        </Button>
      </Box>

      <Box sx={{ display: hasPreview && !isClosing ? "none" : "block", width: "100%" }}>
          <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
            <Stack
              direction="row"
              spacing={1.5}
              sx={{ mb: 2 }}
              alignItems="center"
              flexWrap="wrap"
            >
              <Stack direction="row" spacing={0.75} alignItems="center">
                <Button
                  variant="contained"
                  size="small"
                  onClick={() => setNewCompanyOpen(true)}
                >
                  New Company
                </Button>
                <ExpandableLookupButton label="companies" to="/lookup/companies" />
              </Stack>
              <Stack direction="row" spacing={0.75} alignItems="center">
                <Button
                  variant="contained"
                  size="small"
                  onClick={() => setNewInstrumentOpen(true)}
                >
                  New UUC Instrument
                </Button>
                <ExpandableLookupButton
                  label="UUC instruments"
                  to="/lookup/instruments"
                />
                <Button
                  type="button"
                  variant="contained"
                  size="small"
                  onClick={() => setShowInjectModal(true)}
                  sx={{
                    bgcolor: "#c62828",
                    fontWeight: 700,
                    "&:hover": { bgcolor: "#b71c1c" },
                  }}
                >
                  Inject All Instruments
                </Button>
              </Stack>
              <Stack direction="row" spacing={0.75} alignItems="center">
                <Button
                  variant="contained"
                  size="small"
                  onClick={() => setNewMasterOpen(true)}
                >
                  New Master Equipment
                </Button>
                <ExpandableLookupButton
                  label="master equipment"
                  to="/lookup/masters"
                />
              </Stack>
              <Stack direction="row" spacing={0.75} alignItems="center">
                <input
                  type="file"
                  accept=".json,application/json"
                  ref={fileInputRef}
                  style={{ display: "none" }}
                  onChange={handleLoadJobFile}
                />
                <Button
                  type="button"
                  variant="contained"
                  size="small"
                  onClick={() => fileInputRef.current?.click()}
                  sx={{ bgcolor: "#546e7a", fontWeight: 700, "&:hover": { bgcolor: "#455a64" } }}
                >
                  Load Job File
                </Button>
                <Button
                  type="button"
                  variant="contained"
                  size="small"
                  onClick={handleSaveJobFile}
                  sx={{ bgcolor: "#00897b", fontWeight: 700, "&:hover": { bgcolor: "#00796b" } }}
                >
                  Save Job File
                </Button>
              </Stack>
            </Stack>
            <Grid container spacing={1.5} sx={{ mb: 2 }}>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  label="Starting Cert No."
                  placeholder="26/3864"
                  value={batchDetails.startCertNo}
                  onChange={patchBatchDetails("startCertNo")}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  label="Starting ULR No."
                  placeholder="CC391126000003864F"
                  value={batchDetails.startUlrNo}
                  onChange={patchBatchDetails("startUlrNo")}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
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
            <CompanyLookupBar company={company} onCompanyChange={setCompany} />
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={2}
              alignItems={{ xs: "stretch", sm: "flex-end" }}
              sx={{ mt: 2 }}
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
            <datalist id="location-suggestions">
              {[...new Set(rows.map((row) => row?.location).filter(Boolean))].map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
            <TableContainer>
              <Table
                size="small"
                sx={{ "& .MuiTableCell-root": { borderColor: "divider" } }}
              >
                <TableHead>
                  <TableRow
                    sx={{ "& th": { fontWeight: "bold", bgcolor: "action.hover" } }}
                  >
                    {COLUMN_HEADERS.map((h) => (
                      <TableCell key={h}>{h}</TableCell>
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
                        hasWarning={warningRows.includes(index)}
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
                gap: 1.5,
                mt: 2,
                px: 1,
              }}
            >
              <Button
                type="button"
                variant="contained"
                onClick={() => setShowInjectModal(true)}
                sx={{
                  bgcolor: "#c62828",
                  fontWeight: 700,
                  "&:hover": { bgcolor: "#b71c1c" },
                }}
              >
                Inject All Instruments
              </Button>
              <Button
                id="bulk-submit-btn"
                variant="contained"
                onClick={handleSubmit}
                disabled={submitting}
              >
                {submitting ? "Generating…" : "Submit"}
              </Button>
            </Box>
            {submitAlert && (
              <Alert severity={submitAlert.severity} sx={{ mt: 1.5, mx: 1 }}>
                {submitAlert.message}
              </Alert>
            )}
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
