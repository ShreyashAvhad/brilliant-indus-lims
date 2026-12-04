// The whole HTTP API, written once with Hono so the same code runs locally on
// Node (server/index.js) and on Cloudflare Pages Functions (functions/api/).
// Route bodies are kept in their original Express style through `adapt()`.
import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  firstVal,
  isHydraulicPressureGaugeId,
  isCompoundOrVacuumGaugeId,
  selectDualGaugeMasters,
  selectCoveringMaster,
  mapMaster,
  MASTER_USED_KEYS,
  RESULT_USED_KEYS,
  SR_KEYS,
  parseUserRange,
  selectFinalRow,
  dedupeIds,
  parseMasterIds,
  parseUserSpan,
  mapCmcBands,
  contributingRows,
  applyThermoHygrometerUuc,
  applyCompoundUuc,
  authorizedEnvelope,
  mapUucFinal,
} from "./matching.js";
import { toMasterFullnfinalRow } from "./masterRow.js";

/**
 * Wraps an Express-style handler `(req, res, supabase)` as a Hono handler.
 * req: { params, query, body }; res: { status(code), json(body) }.
 */
function adapt(handler) {
  return async (c) => {
    let body;
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      try {
        body = await c.req.json();
      } catch {
        body = undefined;
      }
    }
    const req = { params: c.req.param(), query: c.req.query(), body };
    let response;
    let statusCode = 200;
    const res = {
      status(code) {
        statusCode = code;
        return res;
      },
      json(payload) {
        response = c.json(payload, statusCode);
        return response;
      },
    };
    await handler(req, res, c.get("supabase"));
    return response || c.json({ error: "No response from handler" }, 500);
  };
}

function mapCompany(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    address: row.address,
  };
}

function mapInstrument(row) {
  if (!row) return null;
  return {
    id: row.id,
    description: row.description,
    sub_type: row.sub_type ?? "",
    unit:
      row.unit ??
      row.uuc_unit ??
      row.parameter_unit ??
      row.display_unit ??
      row.si_unit ??
      "",
    master_unit: row.master_unit ?? row.unit_alt ?? "",
    discipline: row.discipline ?? "",
    method: row.method ?? row.method_of_measurement ?? "",
    procedure: row.procedure ?? row.cal_procedure ?? "",
    parameter: row.parameter ?? row.parameter_name ?? "",
    result_used: row.result_used ?? row.resultUsed ?? "",
    cmc_unit: row.cmc_unit ?? row.cmcUnit ?? "",
    cmc_min: row.cmc_min ?? row.cmcMin ?? null,
    authorized_range_min: row.authorized_range_min ?? null,
    authorized_range_max: row.authorized_range_max ?? null,
  };
}

function publicError(err) {
  if (!err) return "Unexpected server error";
  const code = err.cause?.code || err.code;
  if (
    /fetch failed/i.test(err.message || "") ||
    code === "ENOTFOUND" ||
    code === "EAI_AGAIN" ||
    code === "UND_ERR_CONNECT_TIMEOUT"
  ) {
    return "Cannot reach Supabase. Check SUPABASE_URL in server/.env — copy Project URL from Supabase → Project Settings → API.";
  }
  if (
    /row-level security/i.test(err.message || "") ||
    err.code === "42501"
  ) {
    return "Supabase blocked this save (row-level security). Your role may not be allowed to add this record. Ask an admin to check the Staff → Permissions page.";
  }
  return err.message || "Unexpected server error";
}

function nextId(ids, prefix) {
  const re = new RegExp(`^${prefix}(\\d+)$`);
  let max = 100;
  for (const id of ids) {
    const m = typeof id === "string" && id.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}${max + 1}`;
}

// PGRST202 / 42883: next_entity_id() isn't installed yet
// (DB-units/functions/next_entity_id.sql), so fall back to max+1.
const RPC_MISSING_CODES = new Set(["PGRST202", "42883"]);
const ID_PAGE_SIZE = 1000;

async function selectAllIds(supabase, table) {
  const ids = [];
  for (let from = 0; ; from += ID_PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select("id")
      .order("id")
      .range(from, from + ID_PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) return ids;
    for (const row of data) ids.push(row.id);
  }
}

async function allocateId(supabase, table, prefix) {
  const { data, error } = await supabase.rpc("next_entity_id", {
    p_table: table,
    p_prefix: prefix,
  });
  if (!error && data) return data;
  if (error && !RPC_MISSING_CODES.has(error.code)) throw error;
  return nextId(await selectAllIds(supabase, table), prefix);
}



// ---- Offline sync -------------------------------------------------------
// Everything the app reads, so each device can keep a full local copy and
// answer every lookup (incl. master matching) offline with this same code.
const SYNC_TABLES = ["companies", "uuc_registry", "uuc_final", "master_fullnfinal", "uuc_cmc_ranges"];
// uuc_cmc_ranges is optional: lookups already ignore it when it's missing.
const OPTIONAL_SYNC_TABLES = new Set(["uuc_cmc_ranges"]);
const MISSING_TABLE_CODES = new Set(["PGRST205", "42P01"]);

async function selectAllRows(supabase, table) {
  const rows = [];
  for (let from = 0; ; from += ID_PAGE_SIZE) {
    // No ORDER BY on purpose: the local copy keeps the database's natural row
    // order, which unordered lookups (e.g. .limit(1)) depend on.
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .range(from, from + ID_PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) return rows;
    rows.push(...data);
    if (data.length < ID_PAGE_SIZE) return rows;
  }
}

async function snapshotVersion(tables) {
  // Order-independent fingerprint so a re-ordered but identical table doesn't
  // force every device to re-download.
  const canonical = Object.keys(tables)
    .sort()
    .map((name) => [name, tables[name].map((row) => JSON.stringify(row)).sort()]);
  const bytes = new TextEncoder().encode(JSON.stringify(canonical));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function selectSyncTable(supabase, table) {
  try {
    return await selectAllRows(supabase, table);
  } catch (err) {
    if (OPTIONAL_SYNC_TABLES.has(table) && MISSING_TABLE_CODES.has(err?.code)) return [];
    throw err;
  }
}

// The database bumps public.sync_version on every change to a synced table
// (DB-units/tables/sync_version.sql), so "has anything changed?" is one tiny
// query instead of downloading and hashing every row. Returns null when that
// table isn't installed yet (or this user can't read it): the caller then
// falls back to the content fingerprint.
async function readSyncVersion(supabase) {
  try {
    const { data, error } = await supabase
      .from("sync_version")
      .select("version")
      .eq("id", 1)
      .maybeSingle();
    if (error || data?.version == null) return null;
    return `v${data.version}`;
  } catch {
    return null;
  }
}

async function buildSnapshot(supabase, dbVersion) {
  // The tables are independent, so fetch them side by side.
  const rows = await Promise.all(SYNC_TABLES.map((table) => selectSyncTable(supabase, table)));
  const tables = Object.fromEntries(SYNC_TABLES.map((table, i) => [table, rows[i]]));
  const total = rows.reduce((n, list) => n + list.length, 0);
  // An empty download (e.g. a sign-in the database didn't accept) keeps the
  // content fingerprint, so it never matches a later database version and the
  // device downloads again once the rows are visible.
  const version = dbVersion && total > 0 ? dbVersion : await snapshotVersion(tables);
  return { tables, version };
}

function registerRoutes(app) {
app.get("/api/sync", adapt(async (req, res, supabase) => {
  try {
    // Read the version before the rows: if something changes in between, the
    // device gets the newer rows under the older version and simply downloads
    // once more on its next check.
    const dbVersion = await readSyncVersion(supabase);
    if (dbVersion && req.query.since && req.query.since === dbVersion) {
      return res.json({ version: dbVersion, unchanged: true });
    }
    const { tables, version } = await buildSnapshot(supabase, dbVersion);
    if (req.query.since && req.query.since === version) {
      return res.json({ version, unchanged: true });
    }
    res.json({ version, generatedAt: new Date().toISOString(), tables });
  } catch (err) {
    res.status(502).json({ error: publicError(err) });
  }
}));

app.get("/api/companies", adapt(async (req, res, supabase) => {
  try {
    const { data, error } = await supabase
      .from("companies")
      .select("id, name, address")
      .order("id", { ascending: true });

    // An empty table (or RLS hiding every row) is a valid empty list, but a real
    // query/connection error must surface so the UI doesn't show "no companies".
    if (error) {
      console.error("GET /api/companies:", publicError(error));
      return res.status(502).json({ error: publicError(error) });
    }

    const rows = Array.isArray(data) ? data : [];
    res.json(rows.map(mapCompany));
  } catch (err) {
    console.error("GET /api/companies:", publicError(err));
    res.status(502).json({ error: publicError(err) });
  }
}));

app.get("/api/companies/:id", adapt(async (req, res, supabase) => {
  const { data, error } = await supabase
    .from("companies")
    .select("*")
    .eq("id", req.params.id)
    .maybeSingle();
  if (error) {
    return res.status(500).json({ error: publicError(error) });
  }
  if (!data) {
    return res.status(404).json({ error: "Company not found" });
  }
  res.json(mapCompany(data));
}));

async function findInstrument(supabase, raw) {
  const key = decodeURIComponent(String(raw || "")).trim();
  if (!key) return null;

  const byId = await supabase
    .from("uuc_registry")
    .select("*")
    .eq("id", key)
    .maybeSingle();
  // A connection/permission error must not masquerade as "Instrument not found".
  if (byId.error) throw byId.error;
  if (byId.data) return byId.data;

  const byIdUpper = await supabase
    .from("uuc_registry")
    .select("*")
    .eq("id", key.toUpperCase())
    .maybeSingle();
  if (byIdUpper.data) return byIdUpper.data;

  const byDesc = await supabase
    .from("uuc_registry")
    .select("*")
    .ilike("description", key)
    .limit(5);
  const descRows = byDesc.data || [];
  const exactDesc = descRows.filter(
    (row) => String(row.description || "").toLowerCase() === key.toLowerCase(),
  );
  if (exactDesc.length === 1) return exactDesc[0];
  if (descRows.length === 1) return descRows[0];

  const partial = await supabase
    .from("uuc_registry")
    .select("*")
    .ilike("description", `%${key}%`)
    .limit(5);
  const partialRows = partial.data || [];
  if (partialRows.length === 1) return partialRows[0];

  const byRemark = await supabase
    .from("uuc_final")
    .select("*")
    .eq("remark", key.toUpperCase())
    .limit(1);
  if (byRemark.data && byRemark.data[0]) {
    const row = byRemark.data[0];
    return {
      id: firstVal(row, ["remark", "uuc_id"], key.toUpperCase()),
      description: firstVal(row, ["Description of UUC", "description"], ""),
      sub_type: "",
    };
  }

  const byFinalDesc = await supabase
    .from("uuc_final")
    .select("*")
    .ilike("Description of UUC", key)
    .limit(1);
  if (byFinalDesc.data && byFinalDesc.data[0]) {
    const row = byFinalDesc.data[0];
    return {
      id: firstVal(row, ["remark", "uuc_id"], ""),
      description: firstVal(row, ["Description of UUC", "description"], ""),
      sub_type: "",
    };
  }

  return null;
}

app.get("/api/instruments", adapt(async (req, res, supabase) => {
  const { data, error } = await supabase
    .from("uuc_registry")
    .select("*")
    .order("id");
  if (error) {
    return res.status(500).json({ error: publicError(error) });
  }
  res.json((data || []).map(mapInstrument));
}));

app.get("/api/instruments/:id", adapt(async (req, res, supabase) => {
  try {
    const data = await findInstrument(supabase, req.params.id);
    if (!data) {
      return res.status(404).json({ error: "Instrument not found" });
    }
    res.json(await withAuthorizedRange(supabase, await withCmcUnit(supabase, mapInstrument(data))));
  } catch (err) {
    res.status(500).json({ error: publicError(err) || "Instrument lookup failed" });
  }
}));

async function withCmcUnit(supabase, mapped) {
  if (!mapped?.id) return mapped;
  if (mapped.cmc_unit) return mapped;
  const { data, error } = await supabase
    .from("uuc_cmc_ranges")
    .select("cmc_unit")
    .eq("uuc_id", mapped.id)
    .limit(1);
  if (!error && data && data[0]) {
    mapped.cmc_unit = firstVal(data[0], ["cmc_unit"]) || mapped.unit || "";
  } else {
    mapped.cmc_unit = mapped.unit || "";
  }
  return mapped;
}

async function withAuthorizedRange(supabase, mapped) {
  if (!mapped?.id && !mapped?.description) return mapped;
  let result = mapped.id
    ? await fetchUucFinalRows(supabase, mapped.id)
    : { data: null, error: null };
  if (
    (!result.data || result.data.length === 0) &&
    mapped.description &&
    mapped.description !== mapped.id
  ) {
    result = await fetchUucFinalRows(supabase, mapped.description);
  }
  if (result.error || !result.data || result.data.length === 0) {
    return mapped;
  }
  const envelope = authorizedEnvelope(result.data);
  mapped.authorized_range_min = envelope.authorized_range_min;
  mapped.authorized_range_max = envelope.authorized_range_max;
  return mapped;
}

async function fetchUucFinalRows(supabase, uucId) {
  const key = String(uucId || "").trim();
  const byId = await supabase.from("uuc_final").select("*").eq("uuc_id", key);
  if (!byId.error && byId.data && byId.data.length) {
    return byId;
  }
  const byRemark = await supabase.from("uuc_final").select("*").eq("remark", key);
  if (!byRemark.error && byRemark.data && byRemark.data.length) {
    return byRemark;
  }
  const byRemarkUpper = await supabase
    .from("uuc_final")
    .select("*")
    .eq("remark", key.toUpperCase());
  if (!byRemarkUpper.error && byRemarkUpper.data && byRemarkUpper.data.length) {
    return byRemarkUpper;
  }
  const byDesc = await supabase
    .from("uuc_final")
    .select("*")
    .ilike("Description of UUC", key);
  const descMatch = rowsForSingleUuc(key, byDesc);
  if (descMatch) return descMatch;
  const byDescPartial = await supabase
    .from("uuc_final")
    .select("*")
    .ilike("Description of UUC", `%${key}%`);
  const partialMatch = rowsForSingleUuc(key, byDescPartial);
  if (partialMatch) return partialMatch;
  return byId.error && !byRemark.data ? byId : byRemark;
}

function rowsForSingleUuc(key, result) {
  if (result.error || !result.data || result.data.length === 0) return null;
  const remarks = [
    ...new Set(result.data.map((row) => row.remark || row.uuc_id)),
  ];
  if (remarks.length === 1) return result;
  const exact = result.data.filter(
    (row) =>
      String(row["Description of UUC"] || "").toLowerCase() ===
      String(key).toLowerCase(),
  );
  const exactRemarks = [
    ...new Set(exact.map((row) => row.remark || row.uuc_id)),
  ];
  if (exactRemarks.length === 1) return { data: exact, error: null };
  return null;
}

app.get("/api/match-master", adapt(async (req, res, supabase) => {
  const uucId = String(req.query.uuc_id || req.query.uucId || "").trim();
  if (!uucId) {
    return res.status(400).json({ error: "uuc_id is required" });
  }

  const { data: finalRows, error: finalError } = await fetchUucFinalRows(supabase, uucId);
  if (finalError) {
    return res.status(500).json({ error: publicError(finalError) });
  }
  if (!finalRows || finalRows.length === 0) {
    return res.status(404).json({ error: "No uuc_final row for this UUC" });
  }

  const ordered = [...finalRows].sort((a, b) => {
    const sa = Number(firstVal(a, SR_KEYS, 0)) || 0;
    const sb = Number(firstVal(b, SR_KEYS, 0)) || 0;
    return sa - sb;
  });

  const userRange = parseUserRange(req.query);
  const selected = selectFinalRow(ordered, userRange);
  if (!selected) {
    return res.status(404).json({ error: "No uuc_final row for this UUC" });
  }

  const envelope = authorizedEnvelope(ordered);
  const uuc = mapUucFinal(selected, uucId, envelope);
  const cmc_bands = mapCmcBands(ordered);
  uuc.cmc_bands = cmc_bands;

  const rowsUsed = contributingRows(ordered, parseUserSpan(req.query), selected);
  const usedR09 =
    String(uuc.result_used || "").toUpperCase() === "R-09" ||
    String(uucId).toUpperCase().includes("U-T01") ||
    rowsUsed.some(
      (row) =>
        String(firstVal(row, RESULT_USED_KEYS) || "")
          .trim()
          .toUpperCase() === "R-09",
    );
  if (usedR09) {
    applyThermoHygrometerUuc(uuc, rowsUsed.length ? rowsUsed : ordered);
  } else if (rowsUsed.length > 1) {
    applyCompoundUuc(uuc, rowsUsed);
  }

  const masterIds = dedupeIds(
    rowsUsed.flatMap((row) => parseMasterIds(firstVal(row, MASTER_USED_KEYS))),
  );
  if (masterIds.length === 0) {
    return res.status(404).json({ error: "No masters listed in master_used" });
  }

  const { data: masterRows, error: masterError } = await supabase
    .from("master_fullnfinal")
    .select("*")
    .in("id", masterIds);
  if (masterError) {
    return res.status(500).json({ error: publicError(masterError) });
  }

  const byId = new Map(
    (masterRows || []).map((row) => [String(row.id).trim().toUpperCase(), row]),
  );
  const masters = masterIds
    .map((id) => byId.get(id.toUpperCase()))
    .filter(Boolean)
    .map(mapMaster);

  if (masters.length === 0) {
    return res.status(404).json({ error: "Listed master not found in master_fullnfinal" });
  }

  const userSpan = parseUserSpan(req.query);
  const matchedMasters =
    isHydraulicPressureGaugeId(uucId) && userRange != null
      ? selectCoveringMaster(masters, userRange)
      : isCompoundOrVacuumGaugeId(uucId) && userSpan
        ? selectDualGaugeMasters(masters, userSpan)
        : masters;

  res.json({
    masters: matchedMasters,
    uuc,
    result_used: uuc.result_used,
    cmc_min: uuc.cmc_min,
    cmc_max: uuc.cmc_max,
    cmc_unit: uuc.cmc_unit,
    cmc_bands,
    unit: uuc.unit,
    parameter: uuc.parameter,
    range_min: uuc.range_min,
    range_max: uuc.range_max,
    rh_range_min: uuc.rh_range_min,
    rh_range_max: uuc.rh_range_max,
    range_text: uuc.range_text,
    make: uuc.make,
    accuracy: uuc.accuracy,
    resolution: uuc.resolution,
    authorized_range_min: uuc.authorized_range_min,
    authorized_range_max: uuc.authorized_range_max,
  });
}));

app.post("/api/companies", adapt(async (req, res, supabase) => {
  const { name, address } = req.body || {};
  if (!name || !address) {
    return res.status(400).json({ error: "name and address are required" });
  }
  try {
    const id = await allocateId(supabase, "companies", "C");
    const { data, error } = await supabase
      .from("companies")
      .insert({ id, name, address })
      .select()
      .single();
    if (error) {
      return res.status(500).json({ error: publicError(error) });
    }
    res.status(201).json(mapCompany(data));
  } catch (err) {
    res.status(500).json({ error: publicError(err) });
  }
}));

// Only Lab Managers and Admins may delete a company. The database enforces the
// same rule (DB-units/policies/companies_add_delete.sql); this check gives a
// clear answer instead of a silent "nothing deleted".
const COMPANY_DELETE_ROLES = ["LAB_MANAGER", "ADMIN"];
const DELETE_DENIED = "Only Lab Managers and Admins can delete a company.";

app.delete("/api/companies/:id", adapt(async (req, res, supabase) => {
  const id = String(req.params.id || "").trim();
  if (!id) return res.status(400).json({ error: "company id is required" });
  try {
    const { data: access, error: accessError } = await supabase.rpc("my_access");
    if (accessError) return res.status(502).json({ error: publicError(accessError) });
    const roles = Array.isArray(access?.roles) ? access.roles : [];
    if (!access || access.active === false || !roles.some((r) => COMPANY_DELETE_ROLES.includes(r))) {
      return res.status(403).json({ error: DELETE_DENIED });
    }

    const { data, error } = await supabase.from("companies").delete().eq("id", id).select("id");
    if (error) {
      const status = error.code === "42501" ? 403 : 500;
      return res.status(status).json({ error: status === 403 ? DELETE_DENIED : publicError(error) });
    }
    if (Array.isArray(data) && data.length > 0) return res.json({ id, deleted: true });

    // Nothing deleted: either it doesn't exist, or the database's rules refused.
    const { data: existing, error: lookupError } = await supabase
      .from("companies")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (lookupError) return res.status(500).json({ error: publicError(lookupError) });
    if (!existing) return res.status(404).json({ error: "Company not found" });
    return res.status(403).json({ error: DELETE_DENIED });
  } catch (err) {
    res.status(500).json({ error: publicError(err) });
  }
}));

app.post("/api/instruments", adapt(async (req, res, supabase) => {
  const { description, sub_type } = req.body || {};
  if (!description) {
    return res.status(400).json({ error: "description is required" });
  }
  try {
    const id = await allocateId(supabase, "uuc_registry", "U");
    const { data, error } = await supabase
      .from("uuc_registry")
      .insert({ id, description, sub_type: sub_type || "" })
      .select()
      .single();
    if (error) {
      return res.status(500).json({ error: publicError(error) });
    }
    res.status(201).json(mapInstrument(data));
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Failed to create instrument" });
  }
}));

app.post("/api/masters", adapt(async (req, res, supabase) => {
  const body = req.body || {};
  const rangeMaxNum = Number(body.range_max);
  if (
    !body.name ||
    !body.id_no ||
    !body.cal_agency ||
    !body.range_text ||
    !body.range_max ||
    isNaN(rangeMaxNum) ||
    rangeMaxNum <= 0
  ) {
    return res.status(400).json({
      error:
        "name, id_no, cal_agency, range_text and a valid range_max are required",
    });
  }
  try {
    const id = await allocateId(supabase, "master_fullnfinal", "M");
    const { data: existing, error: srError } = await supabase
      .from("master_fullnfinal")
      .select("sr_no")
      .order("sr_no", { ascending: false })
      .limit(1);
    if (srError) {
      return res.status(500).json({ error: publicError(srError) });
    }
    const srNo = (existing && existing[0] && existing[0].sr_no
      ? Number(existing[0].sr_no)
      : 0) + 1;

    const payload = toMasterFullnfinalRow(body, { id, srNo });

    const { data, error } = await supabase
      .from("master_fullnfinal")
      .insert(payload)
      .select()
      .single();
    if (error) {
      return res.status(500).json({ error: publicError(error) });
    }
    res.status(201).json(mapMaster(data));
  } catch (err) {
    res.status(500).json({ error: err.message || "Failed to create master" });
  }
}));

app.get("/api/masters", adapt(async (req, res, supabase) => {
  const { data, error } = await supabase
    .from("master_fullnfinal")
    .select("*")
    .order("sr_no");
  if (error) {
    return res.status(500).json({ error: publicError(error) });
  }
  res.json((data || []).map(mapMaster));
}));

app.get("/api/masters/:id", adapt(async (req, res, supabase) => {
  const { data, error } = await supabase
    .from("master_fullnfinal")
    .select("*")
    .eq("id", req.params.id)
    .maybeSingle();
  if (error) {
    return res.status(500).json({ error: publicError(error) });
  }
  if (!data) {
    return res.status(404).json({ error: "Master not found" });
  }
  res.json(mapMaster(data));
}));
}

/** @param {{ getSupabase: (c: import("hono").Context) => any }} options */
function createApi({ getSupabase }) {
  const app = new Hono();
  app.use("*", cors());
  app.use("/api/*", async (c, next) => {
    c.set("supabase", getSupabase(c));
    await next();
  });
  app.onError((err, c) => {
    console.error(`${c.req.method} ${c.req.path}:`, publicError(err));
    return c.json({ error: publicError(err) }, 500);
  });
  registerRoutes(app);
  return app;
}

export { createApi, publicError };
