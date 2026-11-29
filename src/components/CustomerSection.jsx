import React, { useState } from "react";
import {
  Grid,
  TextField,
  Paper,
  Typography,
} from "@mui/material";
import CompanyAutocomplete from "./CompanyAutocomplete";
import CollapseAlert from "./common/CollapseAlert";

const rowLabelSx = { fontWeight: "bold", pt: { xs: 0.5, sm: 0 } };

export default function CustomerSection({ form, setForm }) {
  const [error, setError] = useState("");

  const handleSelect = (found, typedId) => {
    setError(
      found
        ? ""
        : `${typedId ? `No company has the ID “${typedId}”.` : "No company matches that name."} Pick a suggestion from the list, or add the company from Bulk entries → Add record → New company.`,
    );
    setForm((prev) => ({
      ...prev,
      customerId: found ? found.id : typedId || "",
      customerName: found ? found.name : "",
      customerAddress: found ? found.address : "",
    }));
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Grid container spacing={1.5} sx={{ alignItems: "center" }}>
        <Grid size={12}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: "bold" }}>
            Customer
          </Typography>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
          <CompanyAutocomplete
            label="Customer ID"
            value={form.customerId}
            onSelect={handleSelect}
          />
        </Grid>
        <Grid size={{ sm: 6, md: 8 }} sx={{ display: { xs: "none", sm: "block" } }} />

        <Grid size={{ xs: 12, sm: 3, md: 2 }}>
          <Typography component="label" htmlFor="customer-company-name" sx={rowLabelSx}>
            Company Name:
          </Typography>
        </Grid>
        <Grid size={{ xs: 12, sm: 9, md: 10 }}>
          <CompanyAutocomplete
            id="customer-company-name"
            searchBy="name"
            label=""
            value={form.customerId}
            onSelect={handleSelect}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 3, md: 2 }}>
          <Typography component="label" htmlFor="customer-address" sx={rowLabelSx}>
            Address:
          </Typography>
        </Grid>
        <Grid size={{ xs: 12, sm: 9, md: 10 }}>
          <TextField
            id="customer-address"
            value={form.customerAddress}
            fullWidth
            size="small"
            multiline
            minRows={2} slotProps={{ input: { readOnly: true } }}/>
        </Grid>

        <Grid size={12}>
          <CollapseAlert open={Boolean(error)} severity="error" onClose={() => setError("")}>
            {error}
          </CollapseAlert>
        </Grid>

        <Grid size={12}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: "bold", mt: 1 }}>
            Challan No.
          </Typography>
        </Grid>
        <Grid size={{ xs: 12, sm: 4, md: 2 }}>
          <TextField
            label="LETTER DTD"
            value={form.challanLetterDtd}
            onChange={(e) =>
              setForm((p) => ({ ...p, challanLetterDtd: e.target.value }))
            }
            fullWidth
            size="small"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4, md: 2 }}>
          <TextField
            label="SRF NO"
            value={form.challanSrfNo}
            onChange={(e) =>
              setForm((p) => ({ ...p, challanSrfNo: e.target.value }))
            }
            fullWidth
            size="small"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4, md: 2 }}>
          <TextField
            label="DTD"
            value={form.challanDtd}
            onChange={(e) =>
              setForm((p) => ({ ...p, challanDtd: e.target.value }))
            }
            fullWidth
            size="small"
          />
        </Grid>
      </Grid>
    </Paper>
  );
}
