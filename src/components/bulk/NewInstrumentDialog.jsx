import React, { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Stack,
  Typography,
  Box,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import axios from "axios";
import { describeApiError } from "../../utils/apiError";
import { refreshInstruments } from "../InstrumentAutocomplete";
import { useNotify } from "../../context/NotifyContext";
import CollapseAlert from "../common/CollapseAlert";

export default function NewInstrumentDialog({ open, onClose }) {
  const [description, setDescription] = useState("");
  const [subType, setSubType] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [createdId, setCreatedId] = useState(null);
  const notify = useNotify();

  const reset = () => {
    setDescription("");
    setSubType("");
    setError("");
    setCreatedId(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (!description.trim()) {
      setError("Enter a description (e.g. PRESSURE GAUGE), then press Create.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await axios.post("/api/instruments", {
        description: description.trim(),
        sub_type: subType.trim(),
      });
      setCreatedId(res.data.id);
      refreshInstruments();
    } catch (err) {
      setError(`Couldn't create the instrument. ${describeApiError(err, "")} Fix that and press Create again.`);
    } finally {
      setLoading(false);
    }
  };

  const copyId = async () => {
    if (!createdId) return;
    try {
      await navigator.clipboard.writeText(createdId);
      notify(`Copied ${createdId}`, "success");
    } catch {
      notify(`Couldn't copy to the clipboard. Select ${createdId} and copy it manually.`, "warning");
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>New UUC Instrument</DialogTitle>
      <DialogContent>
        {createdId ? (
          <Stack spacing={2} className="bil-pop" sx={{ mt: 1, alignItems: "center", textAlign: "center" }}>
            <Typography>Instrument created successfully.</Typography>
            <Box
              sx={{
                fontFamily: "monospace",
                fontSize: 28,
                fontWeight: "bold",
                border: "1px dashed",
                borderColor: "divider",
                px: 3,
                py: 1,
                borderRadius: 1,
              }}
            >
              {createdId}
            </Box>
            <Button startIcon={<ContentCopyIcon />} onClick={copyId}>
              Copy ID
            </Button>
            <Typography variant="caption" color="text.secondary">
              Type this ID (or its description) in a row&apos;s UUC ID or Description cell and pick it from the suggestions.
            </Typography>
          </Stack>
        ) : (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <CollapseAlert open={Boolean(error)} severity="error">{error}</CollapseAlert>
            <TextField
              label="Description"
              placeholder="PRESSURE GAUGE"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              fullWidth
              required
            />
            <TextField
              label="Sub-type"
              placeholder="(Hydraulic bourden type)"
              value={subType}
              onChange={(e) => setSubType(e.target.value)}
              fullWidth
            />
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {createdId ? (
          <Button variant="contained" onClick={handleClose}>Close</Button>
        ) : (
          <>
            <Button onClick={handleClose}>Cancel</Button>
            <Button variant="contained" onClick={handleSubmit} disabled={loading}>
              Create
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
