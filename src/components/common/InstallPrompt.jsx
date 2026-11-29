import React, { useEffect, useState } from "react";
import { Box, Button, IconButton, Paper, Slide, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import IosShareIcon from "@mui/icons-material/IosShare";
import AddBoxOutlinedIcon from "@mui/icons-material/AddBoxOutlined";
import { INSTALL_DISMISS_KEY, installMode } from "../../utils/installMode";

const SHOW_AFTER_MS = 2500;

function readDismissedAt() {
  try {
    return window.localStorage.getItem(INSTALL_DISMISS_KEY);
  } catch {
    return null;
  }
}

function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

// Dev-only: /bulk?install-preview=ios (or android) shows the banner on any device.
function previewMode() {
  if (!import.meta.env.DEV) return null;
  const value = new URLSearchParams(window.location.search).get("install-preview");
  return value === "ios" || value === "android" ? value : null;
}

/** Bottom banner inviting phone/tablet users to install the app. */
export default function InstallPrompt() {
  const [promptEvent, setPromptEvent] = useState(null);
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const onPrompt = (event) => {
      // Keep Chrome's mini-infobar away; we show our own banner instead.
      event.preventDefault();
      setPromptEvent(event);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const timer = setTimeout(() => setReady(true), SHOW_AFTER_MS);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      clearTimeout(timer);
    };
  }, []);

  const mode =
    previewMode() ||
    installMode({
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      maxTouchPoints: navigator.maxTouchPoints,
      standalone: isStandalone(),
      hasPromptEvent: Boolean(promptEvent),
      dismissedAt: readDismissedAt(),
    });

  const dismiss = () => {
    try {
      window.localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()));
    } catch {
      // storage unavailable: hide for this visit only
    }
    setHidden(true);
  };

  const install = async () => {
    if (!promptEvent) return;
    promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => null);
    setPromptEvent(null);
    if (choice?.outcome === "accepted") setHidden(true);
  };

  const open = ready && !hidden && Boolean(mode);

  return (
    <Slide direction="up" in={open} mountOnEnter unmountOnExit>
      <Paper
        elevation={8}
        role="dialog"
        aria-labelledby="install-prompt-title"
        sx={{
          position: "fixed",
          left: 12,
          right: 12,
          bottom: "calc(12px + env(safe-area-inset-bottom))",
          zIndex: (theme) => theme.zIndex.snackbar,
          p: 2,
          borderRadius: 3,
          maxWidth: 480,
          mx: "auto",
        }}
      >
        <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
          <Box
            component="img"
            src="/pwa-64x64.png"
            alt=""
            sx={{ width: 48, height: 48, borderRadius: 2, flexShrink: 0 }}
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography id="install-prompt-title" variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
              Install BI LIMS on this phone
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
              Opens like an app, full screen, and keeps working when the network drops.
            </Typography>
          </Box>
          <IconButton size="small" aria-label="Close" onClick={dismiss} sx={{ mt: -0.5, mr: -0.5 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {mode === "ios" ? (
          <Box
            component="ol"
            sx={{
              m: 0,
              mt: 1.5,
              pl: 2.5,
              color: "text.primary",
              "& li": { typography: "body2", mb: 0.5 },
              "& svg": { fontSize: 18, verticalAlign: "text-bottom", color: "primary.main", mx: 0.25 },
            }}
          >
            <li>
              Tap the <strong>Share</strong> button <IosShareIcon aria-label="Share icon" /> in Safari&apos;s toolbar.
            </li>
            <li>
              Choose <strong>Add to Home Screen</strong> <AddBoxOutlinedIcon aria-label="Add icon" />, then tap{" "}
              <strong>Add</strong>.
            </li>
          </Box>
        ) : null}

        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 1.5 }}>
          <Button size="small" onClick={dismiss}>
            Not now
          </Button>
          {mode === "android" ? (
            <Button size="small" variant="contained" onClick={install} disabled={!promptEvent}>
              Install
            </Button>
          ) : (
            <Button size="small" variant="contained" onClick={dismiss}>
              Got it
            </Button>
          )}
        </Box>
      </Paper>
    </Slide>
  );
}
