import React from "react";
import dayjs from "dayjs";
import { Box, Button, Paper, Stack, Typography, Alert, Chip, Tooltip } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import StaticFields from "../StaticFields";
import StandardEquipment from "../StandardEquipment";
import CalibrationTable from "../CalibrationTable";
import CertificateFooter from "../CertificateFooter";
import { isThermalCertificate } from "../../utils/readings";
import { isMasterExpired } from "../../utils/masterDue";

export const STEPS = [
  { label: "Customer", hint: "Certificate no. & customer" },
  { label: "Instrument", hint: "UUC, range & accuracy" },
  { label: "Master", hint: "Standard equipment" },
  { label: "Preview", hint: "Review the certificate" },
];

function fmt(value) {
  if (!value) return "—";
  const d = dayjs(value);
  return d.isValid() ? d.format("DD.MM.YYYY") : String(value);
}

function Field({ label, value }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.3 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: "break-word" }}>
        {value || "—"}
      </Typography>
    </Box>
  );
}

/** Read-only summary of the editable header / customer / UUC sections. */
function PreviewHeader({ form }) {
  const range =
    form.rangeMin !== "" || form.rangeMax !== ""
      ? `${form.rangeMin || 0} to ${form.rangeMax || "?"} ${form.unit || ""}`.trim()
      : "";
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Typography sx={{ fontWeight: "bold", textAlign: "center", mb: 1.5 }}>
        CALIBRATION CERTIFICATE
      </Typography>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" },
          gap: 1.5,
          mb: 1.5,
        }}
      >
        <Field label="Certificate No" value={form.certificateNo} />
        <Field label="ULR No" value={form.ulrNo} />
        <Field label="Date of Issue" value={fmt(form.dateOfIssue)} />
        <Field label="Date of Calibration" value={fmt(form.dateOfCalibration)} />
        <Field label="Next Due Date" value={fmt(form.nextDueDate)} />
        <Field label="Customer ID" value={form.customerId} />
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5, mb: 1.5 }}>
        <Field label="Customer" value={form.customerName} />
        <Field label="Address" value={form.customerAddress} />
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" },
          gap: 1.5,
        }}
      >
        <Field label="Description of UUC" value={form.descriptionOfUUC} />
        <Field label="Instrument ID" value={String(form.instrumentId || "").replace(/^U-?$/, "")} />
        <Field label="Make" value={form.make} />
        <Field label="Id No." value={form.idNumber} />
        <Field label="Range" value={range} />
        <Field label="Least count / Accuracy" value={[form.resolution, form.accuracy && `±${form.accuracy}%`].filter(Boolean).join(" · ")} />
      </Box>
    </Paper>
  );
}

export default function CertificatePreview({ form, profile, uucData, masters, calibrationData }) {
  return (
    <Box
      sx={{
        border: "2px solid #000",
        p: { xs: 1.5, md: 2.5 },
        bgcolor: "#fff",
        boxShadow: "0 8px 24px -12px rgba(26,35,126,0.25)",
      }}
    >
      <PreviewHeader form={form} />
      <StaticFields
        profile={profile}
        source={{
          instrumentId: form.instrumentId,
          uuc_id: uucData?.id,
          rangeMin: form.rangeMin,
          rangeMax: form.rangeMax,
        }}
      />
      <StandardEquipment calDate={form.dateOfCalibration} masters={masters} />
      <CalibrationTable data={calibrationData} profile={profile} uucData={{ ...(uucData || {}), ...form }} />
      <CertificateFooter
        conversionNote={profile.conversionNote}
        its90={isThermalCertificate({
          instrumentId: form.instrumentId,
          uuc_id: uucData?.id,
        })}
      />
    </Box>
  );
}

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "");

/** Modifier shown in shortcut hints for moving between steps (Alt/⌥ + arrow). */
export const STEP_SHORTCUT = IS_MAC ? "⌥" : "Alt";

export function StepNav({ activeStep, onGoTo }) {
  const last = STEPS.length - 1;
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between", mt: 2, mb: 1 }}>
      <Tooltip describeChild title={activeStep === 0 ? "" : `Previous step (${STEP_SHORTCUT}+←)`}>
        <span>
          <Button
            startIcon={<ArrowBackIcon />}
            disabled={activeStep === 0}
            onClick={() => onGoTo(activeStep - 1)}
          >
            Back
          </Button>
        </span>
      </Tooltip>
      {activeStep < last && (
        <Tooltip describeChild title={`Next step (${STEP_SHORTCUT}+→)`}>
          <Button variant="contained" endIcon={<ArrowForwardIcon />} onClick={() => onGoTo(activeStep + 1)}>
            Next: {STEPS[activeStep + 1].label}
          </Button>
        </Tooltip>
      )}
    </Stack>
  );
}

export function PreviewChecklist({ form, masters, stepDone, onGoTo }) {
  const overdue = masters.filter((m) => isMasterExpired(m, form.dateOfCalibration));
  const items = [
    { label: "Customer selected", done: stepDone[0], step: 0 },
    { label: "Instrument & range entered", done: stepDone[1], step: 1 },
    { label: "Master equipment found", done: stepDone[2], step: 2 },
  ];
  const allDone = items.every((i) => i.done) && overdue.length === 0;
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Stack direction="row" spacing={1} useFlexGap className="bil-stagger" sx={{ flexWrap: "wrap", alignItems: "center" }}>
        <Typography variant="subtitle2" sx={{ mr: 1 }}>
          {allDone ? "Everything looks complete." : "Still to do:"}
        </Typography>
        {items.map((item) => (
          <Chip
            key={item.label}
            icon={item.done ? <CheckCircleOutlineIcon /> : <RadioButtonUncheckedIcon />}
            label={item.label}
            color={item.done ? "success" : "default"}
            variant={item.done ? "filled" : "outlined"}
            onClick={item.done ? undefined : () => onGoTo(item.step)}
            size="small"
          />
        ))}
      </Stack>
      {overdue.length > 0 && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {overdue.map((m) => m.id_no || m.name).join(", ")} {overdue.length === 1 ? "is" : "are"} past
          due for calibration on the selected date. Change the date of calibration on the Customer step or
          update the master&apos;s calibration record before issuing.
        </Alert>
      )}
    </Paper>
  );
}
