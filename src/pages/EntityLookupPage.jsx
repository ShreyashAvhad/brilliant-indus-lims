import React, { useEffect, useMemo, useState } from "react";
import { useParams, Link as RouterLink } from "react-router-dom";
import {
  Container,
  Box,
  Paper,
  Typography,
  TextField,
  InputAdornment,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  Button,
  IconButton,
  Tooltip,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import CheckIcon from "@mui/icons-material/Check";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import axios from "axios";
import { describeApiError } from "../utils/apiError";
import { useNotify } from "../context/NotifyContext";
import EmptyState from "../components/common/EmptyState";
import LoadingState from "../components/common/LoadingState";
import ErrorState from "../components/common/ErrorState";
import { useAuth } from "../auth/AuthProvider";
import { refreshCompanies } from "../components/CompanyAutocomplete";

const ENTITY_CONFIG = {
  companies: {
    title: "Existing Companies",
    label: "companies",
    apiPath: "/api/companies",
    idField: "id",
    // Lab Managers and Admins only; the server and database check the same.
    deletePermission: "delete_company",
    deleteLabel: "company",
    columns: [
      { key: "id", label: "ID" },
      { key: "name", label: "Name" },
      { key: "address", label: "Address" },
    ],
  },
  instruments: {
    title: "Existing UUC Instruments",
    label: "UUC instruments",
    apiPath: "/api/instruments",
    idField: "id",
    columns: [
      { key: "id", label: "ID" },
      { key: "description", label: "Description" },
      { key: "sub_type", label: "Sub-type" },
    ],
  },
  masters: {
    title: "Existing Master Equipment",
    label: "master equipment",
    apiPath: "/api/masters",
    idField: "id",
    columns: [
      { key: "id", label: "ID" },
      { key: "sr_no", label: "Sr. No." },
      { key: "name", label: "Name" },
      { key: "id_no", label: "ID No." },
      { key: "cal_agency", label: "Cal. Agency" },
      { key: "range_text", label: "Range" },
      { key: "cert_no", label: "Cert No." },
      { key: "cal_date", label: "Cal Date" },
      { key: "due_date", label: "Due Date" },
      { key: "expanded_uncertainty", label: "Uncertainty" },
    ],
  },
};

function matchesSearch(row, tokens, columns) {
  if (tokens.length === 0) return true;
  const haystack = columns
    .map((c) => String(row[c.key] ?? ""))
    .join(" ")
    .toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}

export default function EntityLookupPage() {
  const { entityType } = useParams();
  const config = ENTITY_CONFIG[entityType];

  const notify = useNotify();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);
  const { can } = useAuth();
  const canDelete = Boolean(config?.deletePermission && can(config.deletePermission));
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!config) return undefined;
    let alive = true;
    setLoading(true);
    setError("");
    axios
      .get(config.apiPath)
      .then((res) => alive && setRows(Array.isArray(res.data) ? res.data : []))
      .catch((err) => alive && setError(describeApiError(err, "The lookup endpoint wasn't found.")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [config, reloadTick]);

  const tokens = useMemo(
    () => query.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [query],
  );

  const filteredRows = useMemo(
    () => rows.filter((row) => matchesSearch(row, tokens, config?.columns || [])),
    [rows, tokens, config],
  );

  const handleCopyId = async (id) => {
    try {
      await navigator.clipboard.writeText(String(id));
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      notify(`Couldn't copy to the clipboard. Select the ID “${id}” and copy it manually.`, "warning");
    }
  };

  const confirmDelete = async () => {
    const row = pendingDelete;
    if (!row) return;
    const id = row[config.idField];
    setDeleting(true);
    try {
      await axios.delete(`${config.apiPath}/${encodeURIComponent(id)}`);
      setRows((prev) => prev.filter((r) => r[config.idField] !== id));
      if (entityType === "companies") refreshCompanies();
      notify(`Deleted ${id}${row.name ? ` (${row.name})` : ""}.`, "success");
      setPendingDelete(null);
    } catch (err) {
      notify(`Couldn't delete ${id}. ${describeApiError(err, "It may already have been deleted.")}`, "error");
    } finally {
      setDeleting(false);
    }
  };

  if (!config) {
    return (
      <Container maxWidth="sm" sx={{ py: 4 }}>
        <ErrorState
          title="Unknown lookup"
          message={`There is no lookup called “${entityType}”.`}
          hint="Use the navigation bar to open Companies, UUC instruments or Masters."
        />
        <Button component={RouterLink} to="/lookup/companies" sx={{ mt: 2 }}>
          Go to Companies
        </Button>
      </Container>
    );
  }

  // Stagger rows only for the initial list, never while the user is filtering.
  const animateRows = tokens.length === 0;

  return (
    <Container maxWidth="lg" sx={{ py: 2.5 }}>
      <Box sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: "bold" }}>
          {config.title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Search by any word and copy an ID to paste into a certificate or bulk row.
        </Typography>
      </Box>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <TextField
          fullWidth
          size="small"
          placeholder={`Search ${config.label} by any word…`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          sx={{ mb: 2 }} slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
            htmlInput: { "aria-label": `Search ${config.label}` },
          }}/>

        {loading && (
          <LoadingState
            label={`Loading ${config.label}…`}
            columns={Math.min(config.columns.length + 1, 6)}
          />
        )}
        {!loading && error && (
          <ErrorState
            title={`Couldn't load ${config.label}`}
            message={error}
            hint="Once that is fixed, press Try again."
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        )}

        {!loading && !error && rows.length === 0 && (
          <EmptyState
            title={`No ${config.label} yet`}
            description={`Add ${config.label} from Bulk entries → Add record, then come back here to copy their IDs.`}
            action={
              <Button component={RouterLink} to="/bulk" variant="outlined" size="small">
                Go to Bulk entries
              </Button>
            }
          />
        )}

        {!loading && !error && rows.length > 0 && (
          <Box className="bil-fade">
            <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: "block" }} aria-live="polite">
              {filteredRows.length} of {rows.length} {config.label}
            </Typography>
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table size="small" sx={{ minWidth: entityType === "masters" ? 960 : 520 }}>
                <TableHead>
                  <TableRow sx={{ "& th": { fontWeight: "bold", bgcolor: "action.hover" } }}>
                    {config.columns.map((c) => (
                      <TableCell key={c.key}>{c.label}</TableCell>
                    ))}
                    <TableCell align="center">Copy ID</TableCell>
                    {canDelete && <TableCell align="center">Delete</TableCell>}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredRows.map((row, index) => (
                    <TableRow
                      hover
                      key={row[config.idField]}
                      className={animateRows && index < 30 ? "bil-fade" : undefined}
                      style={animateRows && index < 30 ? { animationDelay: `${Math.min(index, 15) * 18}ms` } : undefined}
                    >
                      {config.columns.map((c) => (
                        <TableCell
                          key={c.key}
                          sx={c.key === "id" ? { fontWeight: "bold" } : { whiteSpace: "pre-line" }}
                        >
                          {c.key === "id" ? (
                            <Chip size="small" label={row[c.key]} />
                          ) : (
                            String(row[c.key] ?? "")
                          )}
                        </TableCell>
                      ))}
                      <TableCell align="center">
                        <Tooltip title={copiedId === row[config.idField] ? "Copied!" : "Copy ID"}>
                          <IconButton
                            size="small"
                            aria-label={`Copy ID ${row[config.idField]}`}
                            color={copiedId === row[config.idField] ? "success" : "default"}
                            onClick={() => handleCopyId(row[config.idField])}
                          >
                            {copiedId === row[config.idField] ? (
                              <CheckIcon fontSize="inherit" className="bil-pop" />
                            ) : (
                              <ContentCopyIcon fontSize="inherit" />
                            )}
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                      {canDelete && (
                        <TableCell align="center">
                          <Tooltip title={`Delete this ${config.deleteLabel}`}>
                            <IconButton
                              size="small"
                              color="error"
                              aria-label={`Delete ${row[config.idField]}`}
                              onClick={() => setPendingDelete(row)}
                            >
                              <DeleteOutlineIcon fontSize="inherit" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  {filteredRows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={config.columns.length + (canDelete ? 2 : 1)} align="center">
                        <EmptyState
                          dense
                          icon={<SearchOffOutlinedIcon />}
                          title={`No ${config.label} match “${query.trim()}”`}
                          description="Try fewer or different words — the search matches any column."
                          action={
                            <Button size="small" onClick={() => setQuery("")}>
                              Clear search
                            </Button>
                          }
                        />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}
      </Paper>

      {canDelete && (
        <Dialog
          open={Boolean(pendingDelete)}
          onClose={() => !deleting && setPendingDelete(null)}
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle>Delete {pendingDelete?.[config.idField]}?</DialogTitle>
          <DialogContent>
            <DialogContentText>
              {pendingDelete?.name ? `${pendingDelete.name} will be removed for everyone. ` : "This will be removed for everyone. "}
              This can't be undone. Certificates already generated are not affected.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setPendingDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button color="error" variant="contained" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Container>
  );
}
