import React, { useEffect, useRef, useState } from "react";
import {
  Container,
  Box,
  Typography,
  Paper,
  Grid,
  Stepper,
  Step,
  StepButton,
  Button,
} from "@mui/material";
import CertificatePreview, { PreviewChecklist, StepNav, STEPS, STEP_SHORTCUT } from "../components/certificate/CertificatePreview";
import CollapseAlert from "../components/common/CollapseAlert";
import { ACCURACY_OPTIONS } from "../utils/accuracyOptions";
import { resultLayout } from "../utils/resultTable";
import axios from "axios";
import dayjs from "dayjs";
import CertificateHeader from "../components/CertificateHeader";
import CustomerSection from "../components/CustomerSection";
import UUCDetails from "../components/UUCDetails";
import StaticFields from "../components/StaticFields";
import StandardEquipment from "../components/StandardEquipment";
import { generateResultTableData } from "../utils/calculations";
import { getCertificateProfile } from "../utils/certificateProfile";
import { normalizeMatchPayload, primaryMaster } from "../utils/mappedMasters";
import { pickCmc, inferElectroTemplate, persistElectroResultUsed, overrideFetchedUucTemplate, r14UnitDefaults, isMultimeterCertificate, MULTIMETER_STANDARD_EQUIPMENT, isLowResistanceCertificate, lowResistanceMasters, isElectroTechnicalRow } from "../utils/readings";
import { coercePressureUnit } from "../utils/pressureUnits";

const initialForm = {
  certificateNo: "26 /M- 1667",
  ulrNo: "CC391126000001667F",
  dateOfIssue: dayjs(),
  dateOfCalibration: dayjs(),
  nextDueDate: dayjs(),
  customerId: "",
  customerName: "",
  customerAddress: "",
  challanLetterDtd: "14.04.2026",
  challanSrfNo: "26/04-93",
  challanDtd: "14.04.2026",
  instrumentId: "",
  descriptionOfUUC: "",
  uucSubType: "",
  unit: "",
  masterUnit: "",
  discipline: "",
  method: "",
  procedure: "",
  parameter: "",
  result_used: "",
  template: "",
  test_voltage: "@5000V DC",
  r14_min_unit: "MΩ",
  r14_max_unit: "GΩ",
  cmc_unit: "",
  cmc_min: "",
  cmc_bands: [],
  authorized_range_min: null,
  authorized_range_max: null,
  rangeMin: "",
  rangeMax: "",
  dcv_min: "",
  dcv_max: "",
  dcv_min_unit: "V",
  dcv_max_unit: "V",
  acv_min: "",
  acv_max: "",
  acv_min_unit: "V",
  acv_max_unit: "V",
  dca_min: "",
  dca_max: "",
  dca_min_unit: "A",
  dca_max_unit: "A",
  aca_min: "",
  aca_max: "",
  aca_min_unit: "A",
  aca_max_unit: "A",
  res_min: "",
  res_max: "",
  res_min_unit: "Ω",
  res_max_unit: "Ω",
  resolution: "",
  make: "",
  accuracy: "2.0",
  idNumber: "",
};

const PREFILL_LABELS = {
  rangeMin: "range",
  resolution: "resolution",
  make: "make",
  accuracy: "accuracy",
};

function isBlank(value) {
  return value == null || String(value).trim() === "";
}

function accuracyOptionFor(raw) {
  const n = parseFloat(String(raw ?? "").replace(/[^\d.]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  return ACCURACY_OPTIONS.find((o) => Number(o.value) === n)?.value || null;
}

/**
 * Fields to fill from the matched uuc_final band. A field is only filled when it
 * is empty or still holds the value we filled last time (never a user-typed one).
 * Accuracy starts at a default, so it is filled only if the user never changed it.
 */
function prefillPatch(prev, uuc, autoFilled) {
  const patch = {};
  const canFill = (field) =>
    isBlank(prev[field]) || (autoFilled[field] !== undefined && autoFilled[field] === prev[field]);
  const layout = resultLayout(uuc.template || uuc.result_used || prev.template || prev.result_used);
  const rangeApplies =
    !["R-06", "R-07", "R-14", "R-15"].includes(layout) &&
    !isElectroTechnicalRow({ ...prev, ...uuc, template: uuc.template || prev.template });
  if (
    rangeApplies &&
    canFill("rangeMin") &&
    canFill("rangeMax") &&
    !isBlank(uuc.range_min) &&
    !isBlank(uuc.range_max) &&
    Number.isFinite(Number(uuc.range_min)) &&
    Number.isFinite(Number(uuc.range_max))
  ) {
    patch.rangeMin = String(uuc.range_min);
    patch.rangeMax = String(uuc.range_max);
  }
  if (!isBlank(uuc.resolution) && Number.isFinite(Number(uuc.resolution)) && canFill("resolution")) {
    patch.resolution = String(uuc.resolution);
  }
  if (!isBlank(uuc.make) && canFill("make")) patch.make = String(uuc.make);
  const accuracy = accuracyOptionFor(uuc.accuracy);
  if (
    accuracy &&
    !prev.accuracyEdited &&
    (isBlank(prev.accuracy) || prev.accuracy === initialForm.accuracy || autoFilled.accuracy === prev.accuracy)
  ) {
    patch.accuracy = accuracy;
  }
  return patch;
}

function isTypingTarget(el) {
  if (!el || !(el instanceof Element)) return false;
  if (el.closest("[role='dialog'], [role='listbox'], [role='menu']")) return true;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    return !["button", "checkbox", "radio", "submit", "reset"].includes(el.type);
  }
  return false;
}

export default function CertificatePage() {
  const [form, setForm] = useState(initialForm);
  const [masters, setMasters] = useState([]);
  const [uucData, setUucData] = useState(null);
  const [matchError, setMatchError] = useState("");
  const [activeStep, setActiveStep] = useState(0);
  const [prefilledFields, setPrefilledFields] = useState([]);
  const formRef = useRef(form);
  formRef.current = form;
  const autoFilledRef = useRef({});
  const matchSeqRef = useRef(0);

  const rangeMax = Number(form.rangeMax);

  // `explicitId` is passed when an instrument was just loaded; only then do we
  // prefill empty fields. Range-blur / button searches never prefill.
  const handleSearchMaster = async (explicitId, rangeOverride) => {
    const fromInstrumentLoad = typeof explicitId === "string" && Boolean(explicitId);
    const uucId = fromInstrumentLoad ? explicitId : form.instrumentId;
    if (!uucId) {
      setMasters([]);
      setUucData(null);
      setMatchError("");
      return false;
    }
    setMatchError("");
    const seq = ++matchSeqRef.current;
    const range = rangeOverride || { rangeMin: form.rangeMin, rangeMax: form.rangeMax };
    try {
      const res = await axios.get("/api/match-master", {
        params: {
          uuc_id: uucId,
          rangeMax: range.rangeMax === "" || range.rangeMax == null ? undefined : range.rangeMax,
          rangeMin: range.rangeMin === "" || range.rangeMin == null ? undefined : range.rangeMin,
        },
      });
      if (seq !== matchSeqRef.current) return false;
      const payload = normalizeMatchPayload(res.data);
      const uuc = overrideFetchedUucTemplate(payload.uuc || {});
      setMasters(payload.masters);
      setUucData(uuc);
      if (uuc && uuc.id && fromInstrumentLoad && !rangeOverride) {
        const patch = prefillPatch(formRef.current, uuc, autoFilledRef.current);
        const fields = Object.keys(patch);
        if (fields.length) {
          setForm((prev) => {
            const still = prefillPatch(prev, uuc, autoFilledRef.current);
            const next = { ...prev };
            fields.forEach((f) => {
              if (f in still) next[f] = still[f];
            });
            return next;
          });
          autoFilledRef.current = { ...autoFilledRef.current, ...patch };
          setPrefilledFields(
            [...new Set(fields.map((f) => PREFILL_LABELS[f]).filter(Boolean))],
          );
          // The band's range changes which master covers it, so match again with it.
          if (patch.rangeMin !== undefined) {
            handleSearchMaster(uucId, { rangeMin: patch.rangeMin, rangeMax: patch.rangeMax });
          }
        } else {
          setPrefilledFields([]);
        }
      }
      if (uuc && uuc.id) {
        setForm((prev) => {
          const template = uuc.template || inferElectroTemplate(prev, uuc);
          const units = r14UnitDefaults(prev, uuc);
          return {
          ...prev,
          unit: coercePressureUnit(uuc.unit) || uuc.unit || prev.unit,
          masterUnit: uuc.master_unit || prev.masterUnit,
          discipline: uuc.discipline || prev.discipline,
          method: uuc.method || prev.method,
          procedure: uuc.procedure || prev.procedure,
          parameter: uuc.parameter || prev.parameter,
          template,
          result_used: persistElectroResultUsed(
            template,
            uuc.result_used || prev.result_used,
          ) || template || prev.result_used,
          ...(template === "R-14"
            ? {
                r14_min_unit: uuc.r14_min_unit || units.r14_min_unit,
                r14_max_unit: uuc.r14_max_unit || units.r14_max_unit,
              }
            : {}),
          cmc_unit: uuc.cmc_unit || prev.cmc_unit,
          cmc_min: uuc.cmc_min ?? prev.cmc_min,
          cmc_max: uuc.cmc_max ?? prev.cmc_max,
          cmc_bands: Array.isArray(uuc.cmc_bands) ? uuc.cmc_bands : prev.cmc_bands,
          authorized_range_min:
            uuc.authorized_range_min ?? prev.authorized_range_min,
          authorized_range_max:
            uuc.authorized_range_max ?? prev.authorized_range_max,
        };
        });
      }
      return payload.masters.length > 0;
    } catch (err) {
      if (seq !== matchSeqRef.current) return false;
      setMasters([]);
      setUucData(null);
      const status = err?.response?.status;
      const serverMsg = err?.response?.data?.error;
      setMatchError(
        status === 404
          ? `No master mapping found for ${uucId}${serverMsg ? ` (${serverMsg})` : ""}. Check the Instrument ID or add the mapping in Supabase.`
          : `Couldn't reach the server to find a master${serverMsg ? `: ${serverMsg}` : ""}. Make sure the API is running, then press “Search for Appropriate Master” again.`,
      );
    }
    return false;
  };

  const profile = getCertificateProfile({
    ...form,
    ...(uucData || {}),
    descriptionOfUUC: form.descriptionOfUUC,
    uucSubType: form.uucSubType,
    unit: form.unit || uucData?.unit,
    template: form.template,
    result_used: form.template || form.result_used || uucData?.result_used,
  });

  const calibrationData = generateResultTableData(
    form.template || form.result_used || uucData?.result_used,
    {
      rangeMax,
      rangeMin: form.rangeMin,
      accuracy: form.accuracy,
      equipment: primaryMaster({ masters }),
      conversionFactor: profile.conversionFactor,
      leastCount: form.resolution,
      pointCount: form.pointCount,
      cmcValue: form.cmc_min || pickCmc(uucData),
      cmcBands: form.cmc_bands || uucData?.cmc_bands,
      parameter: form.parameter || uucData?.parameter,
      description: form.parameter || uucData?.parameter,
      unit: form.unit || profile.uucUnit,
      instrumentId: form.instrumentId,
      descriptionOfUUC: form.descriptionOfUUC,
      result_used: form.template || form.result_used || uucData?.result_used,
      template: form.template,
      test_voltage: form.test_voltage,
      r14_min_unit: form.r14_min_unit,
      r14_max_unit: form.r14_max_unit,
      dcv_min: form.dcv_min,
      dcv_max: form.dcv_max,
      dcv_min_unit: form.dcv_min_unit,
      dcv_max_unit: form.dcv_max_unit,
      acv_min: form.acv_min,
      acv_max: form.acv_max,
      acv_min_unit: form.acv_min_unit,
      acv_max_unit: form.acv_max_unit,
      dca_min: form.dca_min,
      dca_max: form.dca_max,
      dca_min_unit: form.dca_min_unit,
      dca_max_unit: form.dca_max_unit,
      aca_min: form.aca_min,
      aca_max: form.aca_max,
      aca_min_unit: form.aca_min_unit,
      aca_max_unit: form.aca_max_unit,
      res_min: form.res_min,
      res_max: form.res_max,
      res_min_unit: form.res_min_unit,
      res_max_unit: form.res_max_unit,
    },
  );

  const resolvedMasters = isLowResistanceCertificate({
    instrumentId: form.instrumentId,
    uuc_id: uucData?.id,
    template: form.template,
    result_used: form.result_used,
    readings: calibrationData,
    calibrationData,
    customPoints: form.customPoints,
  })
    ? lowResistanceMasters({
        readings: calibrationData,
        calibrationData,
        customPoints: form.customPoints,
      })
    : isMultimeterCertificate({
          instrumentId: form.instrumentId,
          uuc_id: uucData?.id,
          template: form.template,
          result_used: form.result_used,
        })
      ? MULTIMETER_STANDARD_EQUIPMENT
      : masters;

  const stepDone = [
    Boolean(form.customerName),
    Boolean(String(form.instrumentId || "").replace(/^U-?$/, "") && form.descriptionOfUUC),
    resolvedMasters.length > 0,
    false,
  ];
  const isPreviewStep = activeStep === STEPS.length - 1;
  const goTo = (step) => setActiveStep(Math.max(0, Math.min(STEPS.length - 1, step)));

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.defaultPrevented || e.shiftKey) return;
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      if (!(e.altKey || e.ctrlKey || e.metaKey)) return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      setActiveStep((s) => Math.max(0, Math.min(STEPS.length - 1, s + delta)));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const preview = (
    <CertificatePreview
      form={form}
      profile={profile}
      uucData={uucData}
      masters={resolvedMasters}
      calibrationData={calibrationData}
    />
  );

  return (
    <Container maxWidth={isPreviewStep ? "lg" : "xl"} sx={{ py: 2.5 }}>
      <Box sx={{ mb: 2, display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: "bold" }}>
            Single Certificate
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Work through the steps on the left — the certificate on the right updates as you type.
            <Box component="span" sx={{ display: { xs: "none", md: "inline" } }}>
              {" "}Press <kbd>{STEP_SHORTCUT}+←</kbd> / <kbd>{STEP_SHORTCUT}+→</kbd> to move between steps.
            </Box>
          </Typography>
        </Box>
      </Box>

      <Paper variant="outlined" sx={{ px: { xs: 1, md: 3 }, py: 2, mb: 2 }}>
        <Stepper nonLinear activeStep={activeStep} alternativeLabel>
          {STEPS.map((step, index) => (
            <Step
              key={step.label}
              completed={stepDone[index]}
              sx={{ "--bil-connector-fill": index > 0 && stepDone[index - 1] ? 1 : 0 }}
            >
              <StepButton
                onClick={() => goTo(index)}
                optional={
                  <Typography variant="caption" color="text.secondary" sx={{ display: { xs: "none", sm: "block" } }}>
                    {step.hint}
                  </Typography>
                }
              >
                {step.label}
              </StepButton>
            </Step>
          ))}
        </Stepper>
      </Paper>

      {isPreviewStep ? (
        <Box key="preview" className="bil-enter">
          <PreviewChecklist
            form={form}
            masters={resolvedMasters}
            stepDone={stepDone}
            onGoTo={goTo}
          />
          {preview}
          <StepNav activeStep={activeStep} onGoTo={goTo} />
        </Box>
      ) : (
        <Grid container spacing={2.5} sx={{ alignItems: "flex-start" }}>
          <Grid size={{ xs: 12, lg: 7 }}>
            {/* All steps stay mounted (hidden when inactive) so section-local state such as
                the typed Instrument ID and range warnings survive switching steps. */}
            <Box
              className={activeStep === 0 ? "bil-stagger" : undefined}
              sx={{ display: activeStep === 0 ? "block" : "none" }}
            >
              <CertificateHeader form={form} setForm={setForm} />
              <CustomerSection form={form} setForm={setForm} />
            </Box>
            <Box
              className={activeStep === 1 ? "bil-stagger" : undefined}
              sx={{ display: activeStep === 1 ? "block" : "none" }}
            >
              <CollapseAlert open={Boolean(matchError)} severity="warning" sx={{ mb: 2 }} onClose={() => setMatchError("")}>
                {matchError}
              </CollapseAlert>
              <CollapseAlert open={!matchError && resolvedMasters.length > 0} severity="success" sx={{ mb: 2 }}>
                Master found: {resolvedMasters.map((m) => m.id_no || m.name).join(", ")}. Continue to{" "}
                <b>Master</b> to review it.
              </CollapseAlert>
              <UUCDetails
                form={form}
                setForm={setForm}
                onSearchMaster={handleSearchMaster}
                prefilledFields={prefilledFields}
                onDismissPrefill={() => setPrefilledFields([])}
              />
            </Box>
            <Box
              className={activeStep === 2 ? "bil-stagger" : undefined}
              sx={{ display: activeStep === 2 ? "block" : "none" }}
            >
              <CollapseAlert open={Boolean(matchError)} severity="warning" sx={{ mb: 2 }} onClose={() => setMatchError("")}>
                {matchError}
              </CollapseAlert>
              <CollapseAlert open={resolvedMasters.length === 0 && !matchError} severity="info" sx={{ mb: 2 }}>
                No master selected yet. Go back to <b>Instrument</b>, enter the UUC Instrument ID and press
                “Search for Appropriate Master”.
              </CollapseAlert>
              <StandardEquipment calDate={form.dateOfCalibration} masters={resolvedMasters} />
              <StaticFields
                profile={profile}
                source={{
                  instrumentId: form.instrumentId,
                  uuc_id: uucData?.id,
                  rangeMin: form.rangeMin,
                  rangeMax: form.rangeMax,
                }}
              />
            </Box>
            <StepNav activeStep={activeStep} onGoTo={goTo} />
          </Grid>
          <Grid size={{ xs: 12, lg: 5 }}>
            <Box
              sx={{
                position: { lg: "sticky" },
                top: { lg: 68 },
                maxHeight: { lg: "calc(100vh - 88px)" },
                overflowY: { lg: "auto" },
                borderRadius: 1,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 0.5 }}>
                <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                  Live preview
                </Typography>
                <Button size="small" onClick={() => goTo(STEPS.length - 1)}>
                  Open full preview
                </Button>
              </Box>
              {/* Scaled like a page thumbnail on wide screens; full size when stacked. */}
              <Box sx={{ zoom: { lg: 0.72 } }}>{preview}</Box>
            </Box>
          </Grid>
        </Grid>
      )}
    </Container>
  );
}
