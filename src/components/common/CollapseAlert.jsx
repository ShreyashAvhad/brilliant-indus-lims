import React, { useRef } from "react";
import { Alert, Collapse } from "@mui/material";

/**
 * Alert that expands in and collapses out. It keeps showing the last message
 * (and severity) while collapsing, so it doesn't change before the animation ends.
 */
export default function CollapseAlert({ open, children, severity = "info", onClose, sx, action, className }) {
  const last = useRef({ children, severity });
  if (open) last.current = { children, severity };
  const shown = open ? { children, severity } : last.current;

  return (
    <Collapse in={Boolean(open)} timeout={{ enter: 260, exit: 200 }} unmountOnExit>
      <Alert severity={shown.severity} onClose={onClose} action={action} className={className} sx={sx}>
        {shown.children}
      </Alert>
    </Collapse>
  );
}
