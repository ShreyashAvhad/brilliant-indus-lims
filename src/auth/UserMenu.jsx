import React, { useState } from "react";
import { Avatar, Box, Divider, IconButton, ListItemIcon, Menu, MenuItem, Tooltip, Typography } from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import { useAuth } from "./AuthProvider";
import { ROLE_LABEL } from "./permissions";

function initials(access) {
  const source = (access?.full_name || access?.email || "?").trim();
  const parts = source.split(/[\s@.]+/).filter(Boolean);
  return ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
}

/** Top-bar avatar: who is signed in, their roles, and Sign out. */
export default function UserMenu() {
  const { access, signOut } = useAuth();
  const [anchor, setAnchor] = useState(null);
  if (!access) return null;
  return (
    <>
      <Tooltip title={access.full_name || access.email}>
        <IconButton
          onClick={(e) => setAnchor(e.currentTarget)}
          aria-label="Account menu"
          aria-haspopup="menu"
          size="small"
          sx={{ ml: 1 }}
        >
          <Avatar sx={{ width: 30, height: 30, fontSize: 13, bgcolor: "rgba(255,255,255,0.2)", color: "#fff" }}>
            {initials(access)}
          </Avatar>
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Box sx={{ px: 2, py: 1, maxWidth: 280 }}>
          <Typography sx={{ fontWeight: 700 }} noWrap>
            {access.full_name || access.email}
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary" }} noWrap>
            {access.email}
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            {(access.roles || []).map((r) => ROLE_LABEL[r] || r).join(", ") || "No role"}
          </Typography>
        </Box>
        <Divider />
        <MenuItem
          onClick={() => {
            setAnchor(null);
            signOut();
          }}
        >
          <ListItemIcon>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          Sign out
        </MenuItem>
      </Menu>
    </>
  );
}
