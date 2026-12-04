import React from "react";
import { Box, Paper, Typography } from "@mui/material";

/** Centered card used by the sign-in and change-password screens. */
export default function AuthScreen({ title, subtitle, children }) {
  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        p: 2,
        bgcolor: "background.default",
      }}
    >
      <Paper variant="outlined" sx={{ width: "100%", maxWidth: 400, p: { xs: 3, sm: 4 }, borderRadius: 2 }}>
        <Typography variant="overline" sx={{ color: "text.secondary", letterSpacing: 1 }}>
          Brilliant Industries · Calibration LIMS
        </Typography>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700, mt: 0.5 }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 1 }}>
            {subtitle}
          </Typography>
        )}
        <Box sx={{ mt: 3 }}>{children}</Box>
      </Paper>
    </Box>
  );
}
