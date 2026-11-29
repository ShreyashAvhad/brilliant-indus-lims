import React, { lazy } from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import theme from "./theme";
import BulkEntriesProvider from "./context/BulkEntriesContext";
import { NotifyProvider } from "./context/NotifyContext";
import AppShell from "./components/AppShell";

const CertificatePage = lazy(() => import("./pages/CertificatePage"));
const BulkCalibrationPage = lazy(() => import("./pages/BulkCalibrationPage"));
const EntityLookupPage = lazy(() => import("./pages/EntityLookupPage"));

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <NotifyProvider>
          <BrowserRouter>
            <Routes>
              {/* The bulk session provider wraps every route so switching pages
                  (certificate, lookups) never discards in-progress bulk work. */}
              <Route element={<BulkEntriesProvider />}>
                <Route element={<AppShell />}>
                  <Route path="/" element={<CertificatePage />} />
                  <Route path="/bulk" element={<BulkCalibrationPage />} />
                  <Route path="/lookup/:entityType" element={<EntityLookupPage />} />
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
        </NotifyProvider>
      </LocalizationProvider>
    </ThemeProvider>
  );
}
