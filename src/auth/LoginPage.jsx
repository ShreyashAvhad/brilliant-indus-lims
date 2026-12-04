import React, { useEffect, useState } from "react";
import { Alert, Button, Stack, TextField } from "@mui/material";
import AuthScreen from "./AuthScreen";
import PasswordField from "./PasswordField";
import { resendConfirmation, useAuth } from "./AuthProvider";

/**
 * Reads what the confirmation email's link left in the address bar (Supabase adds
 * tokens or an error to it), then removes it so nothing sensitive stays in the URL.
 */
function takeConfirmationResult() {
  const { search, hash, pathname } = window.location;
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ""));
  const cameFromLink = query.has("confirmed") || fragment.get("type") === "signup" || fragment.has("error");
  if (!cameFromLink) return null;
  window.history.replaceState(null, "", pathname);
  const error = fragment.get("error_description") || query.get("error_description");
  if (error) {
    return {
      severity: "warning",
      text: /expired|invalid/i.test(error)
        ? "That confirmation link has expired or was already used. Try signing in; if it says your email isn't confirmed, send a new link."
        : error,
    };
  }
  return { severity: "success", text: "Email confirmed. Sign in with the password your admin gave you." };
}

export default function LoginPage() {
  const { signIn, notice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const result = takeConfirmationResult();
    if (result) setMessage(result);
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError({ text: err.message, code: err.code });
      setBusy(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      await resendConfirmation(email);
      setError(null);
      setMessage({ severity: "success", text: `We sent a new confirmation link to ${email.trim()}. Open it, then sign in.` });
    } catch (err) {
      setError({ text: err.message, code: "email_not_confirmed" });
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthScreen title="Sign in" subtitle="Use the email and password your admin gave you.">
      <form onSubmit={submit} noValidate>
        <Stack spacing={2}>
          {message && <Alert severity={message.severity}>{message.text}</Alert>}
          {notice && !error && !message && <Alert severity="info">{notice}</Alert>}
          {error && (
            <Alert
              severity="error"
              action={
                error.code === "email_not_confirmed" ? (
                  <Button color="inherit" size="small" onClick={resend} disabled={resending || !email}>
                    {resending ? "Sending…" : "Resend link"}
                  </Button>
                ) : undefined
              }
            >
              {error.text}
            </Alert>
          )}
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
