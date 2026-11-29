import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { Box, Button, CircularProgress, Paper, Typography } from "@mui/material";
import CloudDownloadOutlinedIcon from "@mui/icons-material/CloudDownloadOutlined";
import CloudOffOutlinedIcon from "@mui/icons-material/CloudOffOutlined";
import {
  SYNC_INTERVAL_MS,
  getOfflineState,
  installOfflineApi,
  loadSnapshot,
  subscribe,
  syncNow,
} from "./offlineData";

installOfflineApi();

const OfflineDataContext = createContext(null);

let cachedState = getOfflineState();
function subscribeState(listener) {
  return subscribe(() => {
    cachedState = getOfflineState();
    listener();
  });
}
const readState = () => cachedState;

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

function FullScreenMessage({ icon, title, children, actions }) {
  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2, bgcolor: "background.default" }}>
      <Paper variant="outlined" sx={{ p: 4, maxWidth: 440, textAlign: "center", borderRadius: 3 }}>
        <Box sx={{ color: "primary.main", mb: 1.5 }}>{icon}</Box>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {children}
        </Typography>
        {actions ? <Box sx={{ mt: 3, display: "flex", gap: 1, justifyContent: "center" }}>{actions}</Box> : null}
      </Paper>
    </Box>
  );
}

/**
 * Loads the offline copy of the lab's data, keeps it in sync, and blocks the
 * app on first launch until a copy has been downloaded.
 */
export default function OfflineDataProvider({ children }) {
  const state = useSyncExternalStore(subscribeState, readState);
  const online = useOnline();
  const [bypass, setBypass] = useState(false);

  useEffect(() => {
    loadSnapshot().then(() => syncNow());
    const timer = setInterval(() => {
      if (navigator.onLine !== false) syncNow();
    }, SYNC_INTERVAL_MS);
    const onOnline = () => syncNow();
    const onVisible = () => {
      if (document.visibilityState === "visible") syncNow();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const value = { ...state, online, syncNow };

  let gate = null;
  if (!state.loaded) {
    gate = (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <CircularProgress size={28} />
      </Box>
    );
  } else if (!state.hasData && !bypass) {
    if (!online) {
      gate = (
        <FullScreenMessage
          icon={<CloudOffOutlinedIcon sx={{ fontSize: 44 }} />}
          title="Connect to the internet once"
          actions={<Button variant="contained" onClick={() => syncNow()}>Try again</Button>}
        >
          This device doesn&apos;t have the lab&apos;s data yet. Connect once so it can download
          everything; after that the app works without internet.
        </FullScreenMessage>
      );
    } else if (state.error) {
      gate = (
        <FullScreenMessage
          icon={<CloudOffOutlinedIcon sx={{ fontSize: 44 }} />}
          title="Couldn't download the lab's data"
          actions={
            <>
              <Button onClick={() => setBypass(true)}>Continue online only</Button>
              <Button variant="contained" onClick={() => syncNow()}>
                Try again
              </Button>
            </>
          }
        >
          {state.error}
        </FullScreenMessage>
      );
    } else {
      gate = (
        <FullScreenMessage
          icon={<CloudDownloadOutlinedIcon sx={{ fontSize: 44 }} />}
          title="Downloading data for offline use…"
          actions={<CircularProgress size={24} />}
        >
          Companies, instruments and master equipment are being saved on this device so the app
          keeps working without internet. This only takes a few seconds.
        </FullScreenMessage>
      );
    }
  }

  return (
    <OfflineDataContext.Provider value={value}>{gate || children}</OfflineDataContext.Provider>
  );
}

export function useOfflineData() {
  return useContext(OfflineDataContext);
}
