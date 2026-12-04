import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import PersonAddAlt1OutlinedIcon from "@mui/icons-material/PersonAddAlt1Outlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import RefreshIcon from "@mui/icons-material/Refresh";
import { Navigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { adminUsers, confirmRedirectUrl, useAuth } from "../auth/AuthProvider";
import { generatePassword, MIN_PASSWORD_LENGTH, PERMISSIONS, ROLE_LABEL, ROLES } from "../auth/permissions";
import { useNotify } from "../context/NotifyContext";

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "Never";

function RoleCheckboxes({ value, onChange, disabled }) {
  const toggle = (key) =>
    onChange(value.includes(key) ? value.filter((r) => r !== key) : [...value, key]);
  return (
    <FormGroup>
      {ROLES.map((r) => (
        <FormControlLabel
          key={r.key}
          control={<Checkbox checked={value.includes(r.key)} onChange={() => toggle(r.key)} disabled={disabled} />}
          label={
            <span>
              {r.label}{" "}
              <Typography component="span" variant="body2" sx={{ color: "text.secondary" }}>
                · {r.hint}
              </Typography>
            </span>
          }
        />
      ))}
    </FormGroup>
  );
}

function CopyablePassword({ value, onChange, label = "Temporary password" }) {
  const notify = useNotify();
  return (
    <TextField
      label={label}
      fullWidth
      value={value}
      onChange={(e) => onChange(e.target.value)}
      helperText={`At least ${MIN_PASSWORD_LENGTH} characters. Give it to them in person; they choose their own on first sign-in.`}
      error={value.length > 0 && value.length < MIN_PASSWORD_LENGTH}
      slotProps={{
        input: {
          sx: { fontFamily: "monospace" },
          endAdornment: (
            <InputAdornment position="end">
              <Tooltip title="New random password">
                <IconButton size="small" aria-label="New random password" onClick={() => onChange(generatePassword())}>
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Copy">
                <IconButton
                  size="small"
                  aria-label="Copy password"
                  onClick={() => navigator.clipboard.writeText(value).then(() => notify("Password copied", "success"))}
                >
                  <ContentCopyIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

function AddStaffDialog({ open, onClose, onDone }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [roles, setRoles] = useState(["TECHNICIAN"]);
  const [password, setPassword] = useState(generatePassword());
  const [forceReset, setForceReset] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setFullName("");
      setEmail("");
      setRoles(["TECHNICIAN"]);
      setPassword(generatePassword());
      setForceReset(true);
      setError("");
      setBusy(false);
    }
  }, [open]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await adminUsers("create", {
        full_name: fullName,
        email,
        roles,
        password,
        force_reset: forceReset,
        redirect_to: confirmRedirectUrl(),
      });
      const who = fullName || email;
      if (result.confirmation_sent === false) {
        onDone(`${who} added, but the confirmation email didn't go out (${result.warning}). Use "Resend email" once email sending is set up.`, "warning");
      } else {
        onDone(`${who} added. They must open the confirmation email, then sign in with the password you give them.`);
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Add staff member</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Full name" fullWidth autoFocus value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <TextField label="Email" type="email" fullWidth value={email} onChange={(e) => setEmail(e.target.value)} />
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Roles</Typography>
            <RoleCheckboxes value={roles} onChange={setRoles} disabled={busy} />
          </Box>
          <CopyablePassword value={password} onChange={setPassword} />
          <FormControlLabel
            control={<Checkbox checked={forceReset} onChange={(e) => setForceReset(e.target.checked)} disabled={busy} />}
            label="Force password change: they must choose their own password when they first sign in"
          />
          <Alert severity="info" variant="outlined">
            They'll get an email asking them to confirm their address. They can't sign in until they do.
          </Alert>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button
          variant="contained"
          onClick={submit}
          disabled={busy || !email.trim() || roles.length === 0 || password.length < MIN_PASSWORD_LENGTH}
        >
          {busy ? "Adding…" : "Add staff member"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function EditRolesDialog({ person, onClose, onDone }) {
  const [roles, setRoles] = useState([]);
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (person) {
      setRoles(person.roles);
      setFullName(person.full_name || "");
      setError("");
      setBusy(false);
    }
  }, [person]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await adminUsers("update", { user_id: person.id, roles, full_name: fullName });
      onDone(`Saved ${fullName || person.email}.`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Dialog open={Boolean(person)} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Edit {person?.email}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Full name" fullWidth value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Roles</Typography>
            <RoleCheckboxes value={roles} onChange={setRoles} disabled={busy} />
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy || roles.length === 0}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function ResetPasswordDialog({ person, onClose, onDone }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (person) {
      setPassword(generatePassword());
      setError("");
      setBusy(false);
    }
  }, [person]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await adminUsers("reset_password", { user_id: person.id, password });
      onDone(`Password reset for ${person.full_name || person.email}. They'll choose a new one when they sign in.`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Dialog open={Boolean(person)} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Reset password for {person?.full_name || person?.email}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <CopyablePassword value={password} onChange={setPassword} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy || password.length < MIN_PASSWORD_LENGTH}>
          {busy ? "Resetting…" : "Reset password"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function StaffTab() {
  const notify = useNotify();
  const { access } = useAuth();
  const [staff, setStaff] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [confirmActive, setConfirmActive] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const { staff: list } = await adminUsers("list");
      setStaff(list);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const done = (message, severity = "success") => {
    setAdding(false);
    setEditing(null);
    setResetting(null);
    notify(message, severity);
    load();
  };

  const runAction = async (person, action, payload, message) => {
    setBusyId(person.id);
    try {
      await adminUsers(action, { user_id: person.id, ...payload });
      notify(message, "success");
      await load();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const setActive = async (person, active) => {
    setConfirmActive(null);
    setBusyId(person.id);
    try {
      await adminUsers("set_active", { user_id: person.id, active });
      notify(`${person.full_name || person.email} ${active ? "reactivated" : "deactivated"}.`, "success");
      await load();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 2, gap: 2, flexWrap: "wrap" }}>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          Accounts are deactivated, never deleted, so the record of who did what stays.
        </Typography>
        <Button variant="contained" startIcon={<PersonAddAlt1OutlinedIcon />} onClick={() => setAdding(true)}>
          Add staff
        </Button>
      </Stack>
      {error && (
        <Alert severity="error" action={<Button onClick={load}>Retry</Button>} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {!staff && !error && <CircularProgress aria-label="Loading staff" />}
      {staff && (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Roles</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Last sign-in</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {staff.map((p) => (
                <TableRow key={p.id} sx={{ opacity: p.active ? 1 : 0.6 }}>
                  <TableCell sx={{ fontWeight: 600 }}>
                    {p.full_name || "—"}
                    {p.id === access?.id && (
                      <Typography component="span" variant="caption" sx={{ ml: 1, color: "text.secondary" }}>(you)</Typography>
                    )}
                  </TableCell>
                  <TableCell>{p.email}</TableCell>
                  <TableCell>
                    <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap" }}>
                      {p.roles.map((r) => (
                        <Chip key={r} label={ROLE_LABEL[r] || r} size="small" color={r === "ADMIN" ? "primary" : "default"} />
                      ))}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap" }}>
                      {!p.active ? (
                        <Chip label="Deactivated" size="small" variant="outlined" />
                      ) : (
                        <>
                          {!p.email_confirmed_at && (
                            <Chip label="Email not confirmed" size="small" color="warning" variant="outlined" />
                          )}
                          {p.must_change_password && (
                            <Chip label="Must change password" size="small" color="info" variant="outlined" />
                          )}
                          {p.email_confirmed_at && !p.must_change_password && (
                            <Chip label="Active" size="small" color="success" variant="outlined" />
                          )}
                        </>
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDate(p.last_sign_in_at)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Button size="small" onClick={() => setEditing(p)} disabled={busyId === p.id}>Edit</Button>
                    {p.active && !p.email_confirmed_at && (
                      <Button
                        size="small"
                        disabled={busyId === p.id}
                        onClick={() =>
                          runAction(p, "resend_confirmation", { redirect_to: confirmRedirectUrl() }, `Confirmation email sent to ${p.email}.`)
                        }
                      >
                        Resend email
                      </Button>
                    )}
                    {p.active && (
                      <Tooltip
                        title={
                          p.must_change_password
                            ? "They no longer have to change their password at next sign-in"
                            : "They must choose a new password the next time they sign in"
                        }
                      >
                        <span>
                          <Button
                            size="small"
                            disabled={busyId === p.id}
                            onClick={() =>
                              runAction(
                                p,
                                "set_force_reset",
                                { force: !p.must_change_password },
                                p.must_change_password
                                  ? `${p.full_name || p.email} no longer has to change their password.`
                                  : `${p.full_name || p.email} must choose a new password at next sign-in.`,
                              )
                            }
                          >
                            {p.must_change_password ? "Cancel force reset" : "Force reset"}
                          </Button>
                        </span>
                      </Tooltip>
                    )}
                    <Button size="small" onClick={() => setResetting(p)} disabled={busyId === p.id || !p.active}>
                      Reset password
                    </Button>
                    {p.active ? (
                      <Button
                        size="small"
                        color="error"
                        onClick={() => setConfirmActive(p)}
                        disabled={busyId === p.id || p.id === access?.id}
                      >
                        Deactivate
                      </Button>
                    ) : (
                      <Button size="small" onClick={() => setActive(p, true)} disabled={busyId === p.id}>
                        Reactivate
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <AddStaffDialog open={adding} onClose={() => setAdding(false)} onDone={done} />
      <EditRolesDialog person={editing} onClose={() => setEditing(null)} onDone={done} />
      <ResetPasswordDialog person={resetting} onClose={() => setResetting(null)} onDone={done} />
      <Dialog open={Boolean(confirmActive)} onClose={() => setConfirmActive(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Deactivate {confirmActive?.full_name || confirmActive?.email}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            They can't sign in any more, and devices they're signed in on lose access the next time they're online.
            You can reactivate them later.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmActive(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => setActive(confirmActive, false)}>Deactivate</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function PermissionsTab() {
  const notify = useNotify();
  const { refreshAccess } = useAuth();
  const [granted, setGranted] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");

  const load = useCallback(async () => {
    setError("");
    const { data, error: err } = await supabase.from("role_permissions").select("role, permission");
    if (err) setError(err.message);
    else setGranted(new Set(data.map((r) => `${r.role}|${r.permission}`)));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (role, permission) => {
    const key = `${role}|${permission}`;
    const on = granted.has(key);
    setSaving(key);
    const { error: err } = on
      ? await supabase.from("role_permissions").delete().eq("role", role).eq("permission", permission)
      : await supabase.from("role_permissions").insert({ role, permission });
    setSaving("");
    if (err) {
      notify(err.message, "error");
      return;
    }
    setGranted((prev) => {
      const next = new Set(prev);
      if (on) next.delete(key);
      else next.add(key);
      return next;
    });
    refreshAccess();
  };

  const rows = useMemo(() => PERMISSIONS, []);

  return (
    <Box>
      <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
        Tick what each role can do. Changes apply straight away; people with several roles get everything their roles allow.
      </Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!granted && !error && <CircularProgress aria-label="Loading permissions" />}
      {granted && (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Role permissions">
            <TableHead>
              <TableRow>
                <TableCell sx={{ minWidth: 260 }}>Action</TableCell>
                {ROLES.map((r) => (
                  <TableCell key={r.key} align="center" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                    {r.label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((perm) => (
                <TableRow key={perm.key} hover>
                  <TableCell>
                    {perm.label}
                    {perm.note && (
                      <Typography variant="caption" sx={{ display: "block", color: "text.secondary" }}>
                        {perm.note}
                      </Typography>
                    )}
                  </TableCell>
                  {ROLES.map((r) => {
                    const key = `${r.key}|${perm.key}`;
                    const lockedOnHere = Boolean(perm.lockedOn?.includes(r.key));
                    // lockedOff: a fixed rule, so the roles it leaves out can't be ticked either.
                    const locked = lockedOnHere || Boolean(perm.lockedOff);
                    const checked = lockedOnHere || granted.has(key);
                    const label = `${r.label}: ${perm.label}`;
                    return (
                      <TableCell key={r.key} align="center">
                        {locked ? (
                          <Tooltip title={perm.lockReason}>
                            <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
                              <Checkbox
                                checked={lockedOnHere}
                                disabled
                                slotProps={{ input: { "aria-label": `${label} (${lockedOnHere ? "always on" : "always off"})` } }}
                              />
                              <LockOutlinedIcon sx={{ fontSize: 14, color: "text.disabled" }} />
                            </Box>
                          </Tooltip>
                        ) : (
                          <Checkbox
                            checked={checked}
                            disabled={saving === key}
                            onChange={() => toggle(r.key, perm.key)}
                            slotProps={{ input: { "aria-label": label } }}
                          />
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}

export default function StaffAdminPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState(0);
  if (!can("manage_staff")) return <Navigate to="/bulk" replace />;
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1200, mx: "auto", width: "100%" }}>
      <Typography variant="h5" component="h1" sx={{ fontWeight: 700, mb: 2 }}>
        Staff &amp; permissions
      </Typography>
      {offline && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          You're offline. Managing staff needs an internet connection.
        </Alert>
      )}
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}>
        <Tab label="Staff" />
        <Tab label="Permissions" />
      </Tabs>
      {tab === 0 ? <StaffTab /> : <PermissionsTab />}
    </Box>
  );
}
