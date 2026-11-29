import React, { useState } from "react";
import { Grid, TextField } from "@mui/material";
import CompanyAutocomplete from "../CompanyAutocomplete";
import CollapseAlert from "../common/CollapseAlert";

export default function CompanyLookupBar({ company, onCompanyChange }) {
  const [error, setError] = useState("");

  const handleSelect = (found, typedId) => {
    if (found) {
      setError("");
      onCompanyChange({ id: found.id, name: found.name, address: found.address });
    } else {
      setError(
        `${typedId ? `No company has the ID “${typedId}”.` : "No company matches that name."} Pick a suggestion from the list, or use Add record → New company.`,
      );
      onCompanyChange({ id: typedId || "", name: "", address: "" });
    }
  };

  return (
    <>
      <Grid container spacing={1.5} sx={{ alignItems: "center" }}>
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
          <CompanyAutocomplete value={company.id} onSelect={handleSelect} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
          <CompanyAutocomplete searchBy="name" value={company.id} onSelect={handleSelect} />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField
            label="Address"
            value={company.address}
            fullWidth
            size="small" slotProps={{ input: { readOnly: true } }}/>
        </Grid>
      </Grid>
      <CollapseAlert open={Boolean(error)} severity="error" sx={{ py: 0, mt: 1.5 }} onClose={() => setError("")}>
        {error}
      </CollapseAlert>
    </>
  );
}
