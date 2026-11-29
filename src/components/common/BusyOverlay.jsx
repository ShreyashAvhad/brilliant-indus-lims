import React, { useSyncExternalStore } from "react";
import { Box, Paper, Typography } from "@mui/material";
import { getBusy, subscribeBusy } from "../../utils/busyOverlay";

/**
 * Full-screen "working on it" overlay (see utils/busyOverlay.js). The spinner
 * is a plain CSS rotation (.bil-spinner in theme.js) on purpose: Chrome runs
 * transform animations off the main thread, so it keeps turning even while a
 * big job is being processed and the page itself can't repaint.
 */
export default function BusyOverlay() {
  const busy = useSyncExternalStore(subscribeBusy, getBusy);
  if (!busy) return null;
  return (
    <Box
      role="alertdialog"
      aria-busy="true"
      aria-live="assertive"
      aria-label={`${busy.title} ${busy.detail}`}
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: (theme) => theme.zIndex.modal + 10,
        bgcolor: "rgba(245,245,245,0.82)",
        display: "grid",
        placeItems: "center",
        p: 2,
        cursor: "progress",
      }}
    >
      <Paper elevation={6} sx={{ px: 4, py: 3.5, borderRadius: 3, textAlign: "center", maxWidth: 380 }}>
        <Box className="bil-spinner" sx={{ mx: "auto", mb: 2 }} />
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          {busy.title}
        </Typography>
        {busy.detail ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {busy.detail}
          </Typography>
        ) : null}
      </Paper>
    </Box>
  );
}
