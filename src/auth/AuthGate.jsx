import React from "react";
import { Box, CircularProgress } from "@mui/material";
import { STAFF_LOGIN_ENABLED, useAuth } from "./AuthProvider";
import LoginPage from "./LoginPage";
import ChangePasswordPage from "./ChangePasswordPage";

/** Shows sign-in / change-password until the user is fully signed in. */
export default function AuthGate({ children }) {
  const { status, access } = useAuth();
  if (!STAFF_LOGIN_ENABLED) return children;
  if (status === "loading") {
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }
  if (status !== "signedIn") return <LoginPage />;
  if (access?.must_change_password) return <ChangePasswordPage />;
  return children;
}
