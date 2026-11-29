import React from "react";
import { Box, Skeleton, Typography } from "@mui/material";

/**
 * Skeleton placeholder shaped like the content that is about to appear.
 * `variant="table"` draws rows of cells; `variant="block"` draws text lines.
 */
export default function LoadingState({ label = "Loading…", variant = "table", rows = 6, columns = 4, sx }) {
  return (
    <Box role="status" aria-live="polite" aria-busy="true" className="bil-fade" sx={{ py: 1, ...sx }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
        {label}
      </Typography>
      {variant === "table" ? (
        <Box sx={{ display: "grid", gap: 0.75 }}>
          {Array.from({ length: rows }, (_, r) => (
            <Box
              key={r}
              sx={{ display: "grid", gridTemplateColumns: `80px repeat(${Math.max(columns - 1, 1)}, 1fr)`, gap: 1.5 }}
            >
              {Array.from({ length: columns }, (__, c) => (
                <Skeleton key={c} variant="rounded" height={22} sx={{ opacity: 1 - r * 0.1 }} />
              ))}
            </Box>
          ))}
        </Box>
      ) : (
        Array.from({ length: rows }, (_, r) => (
          <Skeleton key={r} variant="text" width={`${90 - (r % 3) * 15}%`} />
        ))
      )}
    </Box>
  );
}
