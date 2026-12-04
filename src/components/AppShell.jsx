import React, { Suspense, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import OfflineStatus from "../offline/OfflineStatus";
import UserMenu from "../auth/UserMenu";
import { useAuth } from "../auth/AuthProvider";
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  Box,
  LinearProgress,
  IconButton,
  Tooltip,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import SpeedOutlinedIcon from "@mui/icons-material/SpeedOutlined";
import PrecisionManufacturingOutlinedIcon from "@mui/icons-material/PrecisionManufacturingOutlined";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";

const NAV_ITEMS = [
  { to: "/bulk", label: "Bulk entries", Icon: TableChartOutlinedIcon },
  { to: "/lookup/companies", label: "Companies", Icon: BusinessOutlinedIcon },
  { to: "/lookup/instruments", label: "UUC instruments", Icon: SpeedOutlinedIcon },
  { to: "/lookup/masters", label: "Masters", Icon: PrecisionManufacturingOutlinedIcon },
];

const ADMIN_NAV_ITEM = { to: "/admin/staff", label: "Staff", Icon: AdminPanelSettingsOutlinedIcon };

const navButtonSx = {
  color: "rgba(255,255,255,0.78)",
  borderRadius: 1.5,
  position: "relative",
  transition: "background-color 200ms ease, color 200ms ease",
  "&::after": {
    content: '""',
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 2,
    height: 2,
    borderRadius: 1,
    bgcolor: "#fff",
    transform: "scaleX(0)",
    transition: "transform 240ms cubic-bezier(0.2, 0.7, 0.2, 1)",
  },
  "&:hover": { bgcolor: "rgba(255,255,255,0.08)", color: "#fff" },
  "&.active": { bgcolor: "rgba(255,255,255,0.16)", color: "#fff" },
  "&.active::after": { transform: "scaleX(1)" },
};

export default function AppShell() {
  const { pathname } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { can } = useAuth();
  const navItems = can("manage_staff") ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS;

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AppBar position="sticky" elevation={0} sx={{ borderBottom: "1px solid rgba(255,255,255,0.12)" }}>
        <Toolbar variant="dense" sx={{ gap: { xs: 1, md: 2 }, minHeight: 52 }}>
          <IconButton
            color="inherit"
            edge="start"
            aria-label="Open navigation menu"
            aria-controls="bil-nav-drawer"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
            sx={{ display: { xs: "inline-flex", sm: "none" } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography
            variant="subtitle1"
            component="div"
            sx={{ fontWeight: 700, letterSpacing: 0.3, whiteSpace: "nowrap", mr: { xs: 0, md: 2 }, minWidth: 0 }}
          >
            Brilliant Industries
            <Typography
              component="span"
              sx={{ ml: 1, opacity: 0.85, fontSize: 13, fontWeight: 400, display: { xs: "none", lg: "inline" } }}
            >
              Calibration LIMS
            </Typography>
          </Typography>

          {/* ≥ md: labelled buttons */}
          <Box
            component="nav"
            aria-label="Main"
            sx={{ display: { xs: "none", md: "flex" }, gap: 0.5, overflowX: "auto" }}
          >
            {navItems.map(({ to, label, Icon, end }) => (
              <Button
                key={to}
                component={NavLink}
                to={to}
                end={end}
                startIcon={<Icon fontSize="small" />}
                size="small"
                sx={{
                  ...navButtonSx,
                  textTransform: "none",
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  px: 1.5,
                  "&.active": { ...navButtonSx["&.active"], fontWeight: 700 },
                }}
              >
                {label}
              </Button>
            ))}
          </Box>

          {/* sm – md: icon-only buttons with tooltips */}
          <Box
            component="nav"
            aria-label="Main"
            sx={{ display: { xs: "none", sm: "flex", md: "none" }, gap: 0.5 }}
          >
            {navItems.map(({ to, label, Icon, end }) => (
              <Tooltip key={to} title={label}>
                <IconButton component={NavLink} to={to} end={end} aria-label={label} sx={navButtonSx}>
                  <Icon fontSize="small" />
                </IconButton>
              </Tooltip>
            ))}
          </Box>
          <Box sx={{ ml: "auto", flexShrink: 0, display: "flex", alignItems: "center" }}>
            <OfflineStatus />
            <UserMenu />
          </Box>
        </Toolbar>
      </AppBar>

      {/* < sm: drawer */}
      <Drawer
        id="bil-nav-drawer"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        slotProps={{ paper: { sx: { width: 260 } } }}
      >
        <Box sx={{ px: 2, py: 1.5 }}>
          <Typography sx={{ fontWeight: 700, color: "primary.main" }}>Brilliant Industries</Typography>
          <Typography variant="caption" color="text.secondary">
            Calibration LIMS
          </Typography>
        </Box>
        <Divider />
        <List component="nav" aria-label="Main">
          {navItems.map(({ to, label, Icon, end }) => (
            <ListItemButton
              key={to}
              component={NavLink}
              to={to}
              end={end}
              onClick={() => setDrawerOpen(false)}
              sx={{
                mx: 1,
                borderRadius: 1.5,
                minHeight: 44,
                "&.active": { bgcolor: "rgba(26,35,126,0.1)", color: "primary.main", fontWeight: 700 },
                "&.active .MuiListItemIcon-root": { color: "primary.main" },
              }}
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                <Icon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary={label} />
            </ListItemButton>
          ))}
        </List>
      </Drawer>

      <Box component="main" sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
        <Suspense fallback={<LinearProgress aria-label="Loading page" />}>
          {/* Re-keyed per route so each page eases in on navigation. */}
          <Box key={pathname} className="bil-enter" sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
            <Outlet />
          </Box>
        </Suspense>
      </Box>
    </Box>
  );
}
