import React, { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Stack,
} from "@mui/material";
import axios from "axios";
import { describeApiError } from "../../utils/apiError";
import { refreshCompanies } from "../CompanyAutocomplete";
import CollapseAlert from "../common/CollapseAlert";

export default function NewCompanyDialog({ open, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setName("");
    setAddress("");
    setError("");
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (!name.trim() || !address.trim()) {
      setError("Enter both the company name and its address, then press Create.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await axios.post("/api/companies", { name: name.trim(), address: address.trim() });
      refreshCompanies();
      onCreated(res.data);
      reset();
      onClose();
    } catch (err) {
      setError(`Couldn't create the company. ${describeApiError(err, "")} Fix that and press Create again.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>New Company</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <CollapseAlert open={Boolean(error)} severity="error">{error}</CollapseAlert>
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} fullWidth required />
          <TextField
            label="Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            fullWidth
            required
            multiline
            minRows={2}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose}>Cancel</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={loading}>
          Create
        </Button>
      </DialogActions>
    </Dialog>
  );
}
