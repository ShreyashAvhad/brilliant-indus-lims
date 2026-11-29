import React, { useEffect, useMemo, useState } from "react";
import { Autocomplete, TextField, Box, Typography, Popper, Chip } from "@mui/material";
import axios from "axios";
import { searchInstruments, TYPO_SCORE } from "../utils/instrumentSearch";
import { describeApiError } from "../utils/apiError";

let instrumentsPromise = null;
const listeners = new Set();

/** Drop the cached list (e.g. after creating an instrument) and reload every mounted picker. */
export function refreshInstruments() {
  instrumentsPromise = null;
  listeners.forEach((fn) => fn());
}

function loadInstruments() {
  if (!instrumentsPromise) {
    instrumentsPromise = axios
      .get("/api/instruments")
      .then((res) => (Array.isArray(res.data) ? res.data : []))
      .catch((err) => {
        instrumentsPromise = null;
        throw err;
      });
  }
  return instrumentsPromise;
}

function WidePopper(props) {
  const anchorWidth = props.anchorEl?.clientWidth || 0;
  return (
    <Popper
      {...props}
      placement="bottom-start"
      style={{ ...props.style, width: Math.max(anchorWidth, 460) }}
    />
  );
}

// Bold the parts of `text` that match any query word.
function Highlight({ text, query }) {
  const tokens = String(query || "")
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!tokens.length || !text) return text || null;
  const parts = String(text).split(new RegExp(`(${tokens.join("|")})`, "ig"));
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <Box key={i} component="mark" sx={{ bgcolor: "rgba(26,35,126,0.12)", color: "inherit", borderRadius: 0.5, px: 0.25 }}>
        {part}
      </Box>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

/**
 * Search-as-you-type for UUC instruments: matches the ID (with or without "U-",
 * leading zeros optional), description, sub-type and parameter, and tolerates
 * small typos. Picking a result calls onPick(id, instrument); pressing Enter on
 * free text calls onPick(text, null, event) so exact IDs/descriptions still work
 * without the list.
 *
 * `compact` is for table cells: standard variant, the list only opens while
 * typing (not on click), no clear button. `htmlInputProps` is merged onto the
 * <input> (grid data-* attributes, aria-label, style). `queryFrom` maps the
 * input text to the search query (e.g. ignore a bare "U-" prefix).
 */
export default function InstrumentAutocomplete({
  value,
  onInputChange,
  onPick,
  disabled,
  label = "Instrument ID or name",
  placeholder = "e.g. P01, pressure gauge, vernier",
  compact = false,
  htmlInputProps,
  queryFrom,
  onBlur,
  ariaLabel,
}) {
  const [instruments, setInstruments] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoadError("");
    loadInstruments()
      .then((list) => alive && setInstruments(list))
      .catch((err) => alive && setLoadError(`Couldn't load the instrument list. ${describeApiError(err, "")}`));
    return () => {
      alive = false;
    };
  }, [reloadTick]);

  useEffect(() => {
    const reload = () => setReloadTick((n) => n + 1);
    listeners.add(reload);
    return () => listeners.delete(reload);
  }, []);

  const query = String(queryFrom ? queryFrom(value || "") : value || "").trim();
  const popupOpen = open && query.length > 0;
  const options = useMemo(
    // Rows in the bulk table mount many of these; only search while the list is open.
    () => (query && (open || !compact) ? searchInstruments(instruments, query, 8) : []),
    [instruments, query, open, compact],
  );
  const onlyNearMisses = options.length > 0 && options.every((o) => o._score <= TYPO_SCORE);

  return (
    <Autocomplete
      size="small"
      fullWidth
      freeSolo
      disableClearable={compact}
      disabled={disabled}
      open={popupOpen}
      onOpen={(event) => {
        if (compact && event?.type === "mousedown") return;
        setOpen(true);
      }}
      onClose={() => setOpen(false)}
      value={null}
      inputValue={value}
      options={options}
      filterOptions={(opts) => opts}
      getOptionLabel={(o) => (typeof o === "string" ? o : o.id || "")}
      onInputChange={(_, v, reason) => {
        if (reason === "reset") return;
        onInputChange(v);
      }}
      onChange={(event, v) => {
        if (v && typeof v === "object") {
          onInputChange(v.id);
          onPick(v.id, v, event);
        } else if (typeof v === "string" && v.trim()) {
          onPick(v.trim(), null, event);
        }
      }}
      noOptionsText={
        instruments.length === 0 && !loadError
          ? "Loading instruments…"
          : "No matching instrument. Try a word from the description, e.g. “pressure” or “vernier”."
      }
      slots={{ popper: WidePopper }}
      groupBy={onlyNearMisses ? () => "Did you mean…" : undefined}
      renderOption={(props, o) => {
        const { key, ...rest } = props;
        return (
          <Box component="li" key={o.id} {...rest} sx={{ py: 0.75, gap: 1.25, alignItems: "flex-start !important" }}>
            <Chip
              size="small"
              label={o.id}
              sx={{ fontWeight: 700, fontFamily: "monospace", minWidth: 64, mt: 0.25 }}
              color={o._score >= 80 ? "primary" : "default"}
              variant={o._score >= 80 ? "filled" : "outlined"}
            />
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                <Highlight text={o.description} query={query} />
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap component="div">
                {[o.sub_type, o.parameter, o.unit].filter(Boolean).join(" · ") || "—"}
              </Typography>
            </Box>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          variant={compact ? "standard" : undefined}
          label={compact ? undefined : label}
          placeholder={placeholder}
          onBlur={onBlur}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              ...(ariaLabel ? { "aria-label": ariaLabel } : {}),
              ...htmlInputProps,
            },
          }}
          error={Boolean(loadError)}
          helperText={
            loadError ? (
              <>
                {compact ? "Search unavailable — typing still works." : `${loadError} Check that the API is running.`}{" "}
                <Box
                  component="button"
                  type="button"
                  onClick={() => setReloadTick((n) => n + 1)}
                  sx={{ border: 0, p: 0, background: "none", color: "primary.main", textDecoration: "underline", cursor: "pointer", font: "inherit" }}
                >
                  Retry
                </Box>
              </>
            ) : undefined
          }
        />
      )}
    />
  );
}
