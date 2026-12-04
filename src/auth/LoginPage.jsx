import React, { useState } from "react";
import { Alert, Button, Stack, TextField } from "@mui/material";
import AuthScreen from "./AuthScreen";
import PasswordField from "./PasswordField";
import { useAuth } from "./AuthProvider";

export default function LoginPage() {
  const { signIn, notice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthScreen title="Sign in" subtitle="Use the email and password your admin gave you.">
      <form onSubmit={submit} noValidate>
        <Stack spacing={2}>
          {notice && !error && <Alert severity="info">{notice}</Alert>}
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            autoFocus
            fullWidth
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <PasswordField
            label="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" variant="contained" size="large" disabled={busy || !email || !password}>
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </Stack>
      </form>
    </AuthScreen>
  );
}
