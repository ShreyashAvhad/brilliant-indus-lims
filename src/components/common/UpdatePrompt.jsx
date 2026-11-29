import React from "react";
import { Alert, Button, Snackbar } from "@mui/material";
import { useRegisterSW } from "virtual:pwa-register/react";

// Check for a new deploy every 30 minutes while the app is open (and on every
// page load). Installed copies then offer a one-click reload.
const UPDATE_CHECK_MS = 30 * 60 * 1000;

export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(swUrl, registration) {
      if (!registration) return;
      setInterval(() => {
        if (navigator.onLine) registration.update().catch(() => {});
      }, UPDATE_CHECK_MS);
    },
  });

  if (needRefresh) {
    return (
      <Snackbar open anchorOrigin={{ vertical: "bottom", horizontal: "left" }}>
        <Alert
          severity="info"
          variant="filled"
          action={
            <>
              <Button color="inherit" size="small" onClick={() => setNeedRefresh(false)}>
                Later
              </Button>
              <Button
                color="inherit"
                size="small"
                sx={{ fontWeight: 700 }}
                onClick={() => updateServiceWorker(true)}
              >
                Reload
              </Button>
            </>
          }
        >
          A new version of the app is available. Your bulk job is autosaved.
        </Alert>
      </Snackbar>
    );
  }

  return (
    <Snackbar
      open={offlineReady}
      autoHideDuration={5000}
      onClose={() => setOfflineReady(false)}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
    >
      <Alert severity="success" variant="filled" onClose={() => setOfflineReady(false)}>
        Installed for offline use. The app now opens without internet.
      </Alert>
    </Snackbar>
  );
}
