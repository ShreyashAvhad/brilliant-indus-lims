import React, { lazy } from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import "dayjs/locale/en-gb";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import theme from "./theme";
import BulkEntriesProvider from "./context/BulkEntriesContext";
import { NotifyProvider } from "./context/NotifyContext";
import AppShell from "./components/AppShell";
import UpdatePrompt from "./components/common/UpdatePrompt";
import InstallPrompt from "./components/common/InstallPrompt";
import BusyOverlay from "./components/common/BusyOverlay";
import OfflineDataProvider from "./offline/OfflineDataProvider";
import AuthProvider from "./auth/AuthProvider";
import AuthGate from "./auth/AuthGate";

const BulkCalibrationPage = lazy(() => import("./pages/BulkCalibrationPage"));
const EntityLookupPage = lazy(() => import("./pages/EntityLookupPage"));
const StaffAdminPage = lazy(() => import("./pages/StaffAdminPage"));

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="en-gb">
        <NotifyProvider>
          {/* Sign-in comes first: the data download (OfflineDataProvider) needs it. */}
          <AuthProvider>
            <AuthGate>
              <OfflineDataProvider>
                <BrowserRouter>
                  <Routes>
                    {/* The bulk session provider wraps every route so switching pages
                        (certificate, lookups) never discards in-progress bulk work. */}
                    <Route element={<BulkEntriesProvider />}>
                      <Route element={<AppShell />}>
                        <Route path="/" element={<Navigate to="/bulk" replace />} />
                        <Route path="/bulk" element={<BulkCalibrationPage />} />
                        <Route path="/lookup/:entityType" element={<EntityLookupPage />} />
                        <Route path="/admin/staff" element={<StaffAdminPage />} />
                      </Route>
                    </Route>
                  </Routes>
                </BrowserRouter>
              </OfflineDataProvider>
            </AuthGate>
          </AuthProvider>
          <UpdatePrompt />
          <InstallPrompt />
          <BusyOverlay />
        </NotifyProvider>
      </LocalizationProvider>
    </ThemeProvider>
  );
}
