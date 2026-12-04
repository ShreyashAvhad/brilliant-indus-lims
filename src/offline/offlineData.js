// Keeps a full copy of the lab's reference data (GET /api/sync) on this device
// and answers every GET /api/* lookup from it, using the same API code as the
// server (server/api.js) over a local query engine (server/localSupabase.js).
// Writes (new company/instrument/master) still go to the server and need
// internet; a successful write triggers a re-sync.
import axios, { AxiosError } from "axios";
import { authHeaders, getAccessToken } from "../auth/session";
import { createApi } from "../../server/api.js";
import { createLocalSupabase } from "../../server/localSupabase.js";
import { idbGet, idbSet } from "./idb";

const SNAPSHOT_KEY = "snapshot";
export const SYNC_INTERVAL_MS = 5 * 60 * 1000;

let snapshot = null; // { version, generatedAt, syncedAt, tables }
let snapshotLoaded = false;
let loadPromise = null;
let syncing = null;
let lastError = null;
const listeners = new Set();

const localApi = createApi({
  getSupabase: () => createLocalSupabase(() => snapshot?.tables || null),
});

function emit() {
  for (const listener of listeners) listener();
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getOfflineState() {
  return {
    loaded: snapshotLoaded,
    hasData: Boolean(snapshot?.tables),
    version: snapshot?.version || null,
    syncedAt: snapshot?.syncedAt || null,
    counts: snapshot?.tables
      ? Object.fromEntries(Object.entries(snapshot.tables).map(([name, rows]) => [name, rows.length]))
      : null,
    syncing: Boolean(syncing),
    error: lastError,
  };
}

/** Read the stored copy from IndexedDB (once). */
export function loadSnapshot() {
  if (!loadPromise) {
    loadPromise = idbGet(SNAPSHOT_KEY)
      .then((stored) => {
        if (stored?.tables && !snapshot) snapshot = stored;
      })
      .catch(() => {})
      .finally(() => {
        snapshotLoaded = true;
        emit();
      });
  }
  return loadPromise;
}

async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    // best effort
  }
}

function hasRows(snap) {
  return Boolean(snap?.tables && Object.values(snap.tables).some((rows) => rows?.length));
}

/** Download the latest data if it changed. Safe to call often. */
export function syncNow() {
  if (syncing) return syncing;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return Promise.resolve(false);
  }
  // With staff login on, the database only shows rows to a signed-in user: a request
  // without a token would come back empty. Wait for the token instead.
  if (import.meta.env.VITE_STAFF_LOGIN === "on" && !getAccessToken()) {
    return Promise.resolve(false);
  }
  syncing = (async () => {
    emit();
    try {
      const since = snapshot?.version ? `?since=${encodeURIComponent(snapshot.version)}` : "";
      const res = await fetch(`/api/sync${since}`, { cache: "no-store", headers: authHeaders() });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) {
        throw new Error(body?.error || `Sync failed (${res.status})`);
      }
      const now = new Date().toISOString();
      const firstTime = !snapshot;
      if (body.unchanged && snapshot) {
        snapshot = { ...snapshot, syncedAt: now };
      } else if (body.tables) {
        // An all-empty download means the server didn't recognise the sign-in (the lab's
        // data is never empty): keep the copy we have rather than wiping it.
        const rowCount = Object.values(body.tables).reduce((n, rows) => n + (rows?.length || 0), 0);
        if (rowCount === 0 && hasRows(snapshot)) {
          throw new Error("The server sent no data (sign-in not recognised). Kept the data on this device.");
        }
        snapshot = { version: body.version, generatedAt: body.generatedAt, syncedAt: now, tables: body.tables };
      } else {
        throw new Error("Sync returned no data");
      }
      await idbSet(SNAPSHOT_KEY, snapshot).catch(() => {});
      if (firstTime) requestPersistentStorage();
      lastError = null;
      return true;
    } catch (err) {
      if (navigator.onLine === false) lastError = null;
      else if (err instanceof TypeError) lastError = "Can't reach the server.";
      else lastError = err.message || "Sync failed";
      return false;
    } finally {
      syncing = null;
      emit();
    }
  })();
  return syncing;
}

// ---- axios: answer GET /api/* locally ----------------------------------

function apiPath(config) {
  const full = new URL(axios.getUri(config), window.location.origin);
  if (full.origin !== window.location.origin || !full.pathname.startsWith("/api/")) return null;
  return full;
}

function toAxiosResponse(config, status, data) {
  const response = { data, status, statusText: String(status), headers: {}, config, request: null };
  const valid = config.validateStatus ? config.validateStatus(status) : status >= 200 && status < 300;
  if (valid) return response;
  throw new AxiosError(
    `Request failed with status code ${status}`,
    status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
    config,
    null,
    response,
  );
}

export function installOfflineApi() {
  const networkAdapter = axios.getAdapter(axios.defaults.adapter);
  axios.defaults.adapter = async (config) => {
    const url = apiPath(config);
    const method = String(config.method || "get").toLowerCase();
    if (url && method === "get" && url.pathname !== "/api/sync" && snapshot?.tables) {
      const res = await localApi.fetch(new Request(url.href));
      const data = await res.json().catch(() => null);
      return toAxiosResponse(config, res.status, data);
    }
    if (url && method !== "get" && navigator.onLine === false) {
      return toAxiosResponse(config, 503, {
        error: "You're offline. Adding or deleting records needs an internet connection.",
        offline: true,
      });
    }
    if (url) {
      // Requests that reach the server carry the signed-in user's token, so the
      // database's row-level security knows who is asking.
      const headers = authHeaders();
      for (const [name, value] of Object.entries(headers)) config.headers?.set?.(name, value);
    }
    const response = await networkAdapter(config);
    if (url && method !== "get" && response.status < 300) {
      // A new or deleted company/instrument/master: bring the local copy up to
      // date before the caller looks it up again.
      await syncNow();
    }
    return response;
  };
}
