import React from "react";
import { Alert, AlertTitle, Button } from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";

/**
 * Error panel: what happened (title + message) and what to do next (hint + retry).
 */
export default function ErrorState({ title = "Something went wrong", message, hint, onRetry, retryLabel = "Try again", sx }) {
  return (
    <Alert
      severity="error"
      className="bil-pop"
      sx={sx}
      action={
        onRetry ? (
          <Button color="inherit" size="small" startIcon={<RefreshIcon />} onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : undefined
      }
    >
      <AlertTitle sx={{ fontWeight: 700 }}>{title}</AlertTitle>
      {message}
      {hint && (
        <>
          {message ? " " : null}
          {hint}
        </>
      )}
    </Alert>
  );
}
