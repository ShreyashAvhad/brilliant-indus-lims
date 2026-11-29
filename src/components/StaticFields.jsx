import React from "react";
import { Grid, TextField, Paper, Typography } from "@mui/material";
import { isT01Row, isT06Row, isThermalT02Row, isThermalT07Row, T01_SOURCE_USED, T06_SOURCE_USED, thermalAdvancedSourceLines, thermalSourceLines } from "../utils/readings";

export default function StaticFields({ profile, source }) {
  const fields = [
    { label: "Location", value: "--" },
    { label: "Condition when received", value: "Satisfactory" },
    { label: "Environmental Conditions", value: "" },
    {
      label: "Method of measurement",
      value: profile?.method || "",
    },
    { label: "Place of calibration", value: "At-Site" },
    {
      label: "Discipline",
      value: profile?.discipline || "",
    },
    ...(isT01Row(source)
      ? [{ label: "Source Used", value: T01_SOURCE_USED, boldValue: true }]
      : isT06Row(source)
        ? [{ label: "Source Used", value: T06_SOURCE_USED, boldValue: true }]
      : isThermalT02Row(source) && thermalSourceLines(source).length
        ? [{
            label: "Source Used",
            value: thermalSourceLines(source).join("\n"),
            boldValue: true,
            multiline: true,
          }]
      : isThermalT07Row(source) && thermalAdvancedSourceLines(source).length
        ? [{
            label: "Source Used",
            value: thermalAdvancedSourceLines(source).join("\n"),
            boldValue: true,
            multiline: true,
          }]
        : []),
    {
      label: "Reference Standard/Cal. Procedure No.",
      value: profile?.procedure || "",
    },
  ];

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Grid container spacing={1} sx={{ alignItems: "center" }}>
        {fields.map((field) => (
          <React.Fragment key={field.label}>
            <Grid size={{ xs: 12, sm: 4, md: 3 }}>
              <Typography sx={{ fontWeight: "bold", pt: { xs: 0.5, sm: 0 } }}>{field.label}:</Typography>
            </Grid>
            <Grid size={{ xs: 12, sm: 8, md: 9 }}>
              <TextField
                value={field.value}
                slotProps={{ input: { readOnly: true }, htmlInput: { "aria-label": field.label } }}
                fullWidth
                size="small"
                multiline={Boolean(field.multiline)}
                minRows={field.multiline ? 2 : undefined}
                sx={field.boldValue ? { "& textarea, & input": { fontWeight: 700 } } : undefined}
              />
            </Grid>
          </React.Fragment>
        ))}
      </Grid>
    </Paper>
  );
}
