import React, { useState } from "react";
import { Alert, Button, Stack } from "@mui/material";
import AuthScreen from "./AuthScreen";
import PasswordField from "./PasswordField";
import { useAuth } from "./AuthProvider";
import { MIN_PASSWORD_LENGTH } from "./permissions";

export default function ChangePasswordPage() {
  const { changeOwnPassword, signOut, access } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!navigator.onLine) {
      setError("Changing your password needs an internet connection.");
      return;
    }
    setBusy(true);
    try {
      await changeOwnPassword(password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthScreen
      title="Choose your password"
      subtitle={`Welcome${access?.full_name ? `, ${access.full_name}` : ""}. Replace the temporary password with one only you know.`}
    >
      <form onSubmit={submit} noValidate>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <PasswordField
            label="New password"
            autoComplete="new-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={tooShort}
            helperText={`At least ${MIN_PASSWORD_LENGTH} characters`}
          />
          <PasswordField
            label="Type it again"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={mismatch}
            helperText={mismatch ? "The two passwords don't match" : " "}
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={busy || password.length < MIN_PASSWORD_LENGTH || password !== confirm}
          >
            {busy ? "Saving…" : "Save password"}
          </Button>
          <Button onClick={signOut} disabled={busy}>
            Sign out
          </Button>
        </Stack>
      </form>
    </AuthScreen>
  );
}
