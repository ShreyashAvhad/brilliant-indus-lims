import { describe, expect, it } from "vitest";
import { createApi } from "./api.js";
import { createLocalSupabase } from "./localSupabase.js";

const baseTables = () => ({
  companies: [{ id: "C101", name: "Acme", address: "Thane" }],
  uuc_registry: [],
  uuc_final: [],
  master_fullnfinal: [],
  uuc_cmc_ranges: [],
});

// Counts the table reads so we can tell the cheap check from a full download.
function countingDb(tables) {
  const db = createLocalSupabase(() => tables);
  const reads = [];
  return {
    reads,
    from(table) {
      reads.push(table);
      return db.from(table);
    },
  };
}

async function sync(tables, since) {
  const db = countingDb(tables);
  const api = createApi({ getSupabase: () => db });
  const url = `http://x/api/sync${since ? `?since=${encodeURIComponent(since)}` : ""}`;
  const res = await api.fetch(new Request(url));
  return { status: res.status, body: await res.json(), reads: db.reads };
}

describe("GET /api/sync", () => {
  it("answers 'unchanged' from sync_version alone when the version matches", async () => {
    const tables = { ...baseTables(), sync_version: [{ id: 1, version: 7 }] };
    const first = await sync(tables);
    expect(first.body.version).toBe("v7");
    expect(first.body.tables.companies).toHaveLength(1);

    const again = await sync(tables, "v7");
    expect(again.body).toEqual({ version: "v7", unchanged: true });
    expect(again.reads).toEqual(["sync_version"]);
  });

  it("downloads everything when the database version moved on", async () => {
    const tables = { ...baseTables(), sync_version: [{ id: 1, version: 8 }] };
    const res = await sync(tables, "v7");
    expect(res.body.version).toBe("v8");
    expect(res.body.tables.companies).toHaveLength(1);
  });

  it("falls back to the content fingerprint without sync_version", async () => {
    const tables = baseTables();
    const first = await sync(tables);
    expect(first.body.version).toMatch(/^[0-9a-f]{24}$/);
    const again = await sync(tables, first.body.version);
    expect(again.body.unchanged).toBe(true);
  });

  it("never stamps an empty download with the database version", async () => {
    const empty = {
      companies: [], uuc_registry: [], uuc_final: [], master_fullnfinal: [], uuc_cmc_ranges: [],
      sync_version: [{ id: 1, version: 3 }],
    };
    const res = await sync(empty);
    expect(res.body.version).not.toBe("v3");
  });
});
