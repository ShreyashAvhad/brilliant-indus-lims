import React from "react";
import { Box, Typography } from "@mui/material";
import InboxOutlinedIcon from "@mui/icons-material/InboxOutlined";

/** Centered "nothing here yet" message with an optional next action. */
export default function EmptyState({ icon, title, description, action, dense = false, sx }) {
  return (
    <Box
      className="bil-fade"
      role="status"
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: 0.75,
        py: dense ? 2 : 4,
        px: 2,
        color: "text.secondary",
        ...sx,
      }}
    >
      <Box
        aria-hidden
        sx={{
          display: "grid",
          placeItems: "center",
          width: dense ? 36 : 48,
          height: dense ? 36 : 48,
          borderRadius: "50%",
          bgcolor: "rgba(26,35,126,0.07)",
          color: "primary.main",
          mb: 0.5,
          "& svg": { fontSize: dense ? 20 : 26 },
        }}
      >
        {icon || <InboxOutlinedIcon />}
      </Box>
      {title && (
        <Typography variant="subtitle2" component="p" sx={{ color: "text.primary", fontWeight: 700 }}>
          {title}
        </Typography>
      )}
      {description && (
        <Typography variant="body2" sx={{ maxWidth: 460 }}>
          {description}
        </Typography>
      )}
      {action && <Box sx={{ mt: 1 }}>{action}</Box>}
    </Box>
  );
}
