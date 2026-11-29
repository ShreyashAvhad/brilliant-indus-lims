import React, { createContext, useCallback, useContext, useState } from "react";
import { Snackbar, Alert } from "@mui/material";

const NotifyContext = createContext(() => {});

export function NotifyProvider({ children }) {
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, severity = "info") => {
    setToast({ message, severity, id: Date.now() });
  }, []);

  const handleClose = (_, reason) => {
    if (reason === "clickaway") return;
    setToast(null);
  };

  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <Snackbar
        key={toast?.id}
        open={Boolean(toast)}
        autoHideDuration={toast?.severity === "error" ? 8000 : 4500}
        onClose={handleClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        {toast ? (
          <Alert onClose={handleClose} severity={toast.severity} variant="filled" sx={{ width: "100%" }}>
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </NotifyContext.Provider>
  );
}

export function useNotify() {
  return useContext(NotifyContext);
}
