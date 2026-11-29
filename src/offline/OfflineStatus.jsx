import React, { useEffect, useState } from "react";
import dayjs from "dayjs";
import { Box, Button, CircularProgress, Tooltip } from "@mui/material";
import CloudDoneOutlinedIcon from "@mui/icons-material/CloudDoneOutlined";
import CloudOffOutlinedIcon from "@mui/icons-material/CloudOffOutlined";
import SyncProblemOutlinedIcon from "@mui/icons-material/SyncProblemOutlined";
import { useOfflineData } from "./OfflineDataProvider";

const STALE_MS = 24 * 60 * 60 * 1000;

function ago(iso, now) {
  if (!iso) return "never";
  const minutes = Math.round((now - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return dayjs(iso).format("DD/MM/YYYY HH:mm");
}

/** Top-bar indicator: offline-data freshness, offline state, and "Sync now". */
export default function OfflineStatus() {
  const data = useOfflineData();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  if (!data?.hasData) return null;

  const stale = data.syncedAt && now - new Date(data.syncedAt).getTime() > STALE_MS;
  const when = ago(data.syncedAt, now);
  let icon = <CloudDoneOutlinedIcon fontSize="small" />;
  let label = `Synced ${when}`;
  let color = "rgba(255,255,255,0.85)";
  if (!data.online) {
    icon = <CloudOffOutlinedIcon fontSize="small" />;
    label = "Offline";
    color = "#ffca28";
  } else if (data.syncing) {
    icon = <CircularProgress size={14} color="inherit" />;
    label = "Syncing…";
  } else if (data.error || stale) {
    icon = <SyncProblemOutlinedIcon fontSize="small" />;
    label = data.error ? `Not synced · ${when}` : `Synced ${when}`;
    color = "#ffca28";
  }

  const counts = data.counts || {};
  const tooltip = [
    data.online ? null : "No internet: lookups use the data saved on this device.",
    `Offline data saved ${when}.`,
    `${counts.companies ?? 0} companies · ${counts.uuc_registry ?? 0} instruments · ${counts.master_fullnfinal ?? 0} masters`,
    data.error ? `Last sync attempt: ${data.error} Everything still works with the saved data.` : null,
    data.online ? "Click to sync now." : "It will sync automatically when you're back online.",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <Tooltip title={<Box sx={{ whiteSpace: "pre-line" }}>{tooltip}</Box>}>
      <span>
        <Button
          size="small"
          onClick={() => data.syncNow()}
          disabled={!data.online || data.syncing}
          startIcon={icon}
          aria-label={`${label}. ${data.online ? "Sync now" : ""}`}
          sx={{
            color,
            textTransform: "none",
            whiteSpace: "nowrap",
            "&.Mui-disabled": { color },
            "& .MuiButton-startIcon": { mr: { xs: 0, sm: 0.75 } },
          }}
        >
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
            {label}
          </Box>
        </Button>
      </span>
    </Tooltip>
  );
}
