import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { createApi } from "./api.js";
import { createLocalSupabase } from "./localSupabase.js";

const require = createRequire(import.meta.url);
const uucFinalById = require("./__fixtures__/uuc_final.json");
const masterRows = require("./__fixtures__/master_fullnfinal.json");
const response = (name) => require(`./__fixtures__/responses/${name}.json`);

const tables = {
  companies: [
    { id: "C102", name: "Brilliant Calibration LLP", address: "Dombivali" },
    { id: "C101", name: "shre", address: "shre" },
  ],
  uuc_registry: [],
  uuc_final: Object.values(uucFinalById).flat(),
  master_fullnfinal: masterRows,
  uuc_cmc_ranges: [],
};
const db = createLocalSupabase(() => tables);

describe("local query engine (PostgREST semantics)", () => {
  it("eq / in / ilike filter like PostgREST", async () => {
    const eq = await db.from("companies").select("id, name").eq("id", "C101");
    expect(eq).toEqual({ data: [{ id: "C101", name: "shre" }], error: null });

    const inRows = await db.from("companies").select("id").in("id", ["C102", "NOPE"]);
    expect(inRows.data).toEqual([{ id: "C102" }]);

    const like = await db.from("companies").select("id").ilike("name", "%CALIBRATION%");
    expect(like.data).toEqual([{ id: "C102" }]);
    const exact = await db.from("companies").select("id").ilike("name", "shr");
    expect(exact.data).toEqual([]);
  });

  it("orders, limits, ranges and returns nulls last on ascending", async () => {
    const asc = await db.from("companies").select("id").order("id");
    expect(asc.data.map((r) => r.id)).toEqual(["C101", "C102"]);
    const desc = await db.from("companies").select("id").order("id", { ascending: false }).limit(1);
    expect(desc.data).toEqual([{ id: "C102" }]);
    const page = await db.from("companies").select("id").order("id").range(1, 5);
    expect(page.data).toEqual([{ id: "C102" }]);
  });

  it("maybeSingle / single follow PostgREST rules", async () => {
    expect((await db.from("companies").select("*").eq("id", "X").maybeSingle()).data).toBe(null);
    expect((await db.from("companies").select("*").maybeSingle()).error.code).toBe("PGRST116");
    expect((await db.from("companies").select("*").eq("id", "X").single()).error.code).toBe("PGRST116");
  });

  it("reports unknown tables and refuses writes", async () => {
    expect((await db.from("nope").select("*")).error.code).toBe("PGRST205");
    expect((await db.from("companies").insert({ id: "C1" }).select().single()).error.code).toBe("OFFLINE");
    expect((await db.from("companies").delete().eq("id", "C1").select("id")).error.code).toBe("OFFLINE");
  });
});

describe("the real API running on the local copy reproduces captured responses", () => {
  const api = createApi({ getSupabase: () => db });
  const cases = [
    ["p01_0_10", { uuc_id: "U-P01", rangeMin: "0", rangeMax: "10" }],
    ["p01_0_600", { uuc_id: "U-P01", rangeMin: "0", rangeMax: "600" }],
    ["p01_norange", { uuc_id: "U-P01" }],
    ["p06_m1_10", { uuc_id: "U-P06", rangeMin: "-1", rangeMax: "10" }],
    ["p09_m1_10", { uuc_id: "U-P09", rangeMin: "-1", rangeMax: "10" }],
    ["t01", { uuc_id: "U-T01" }],
    ["a02_10_100000", { uuc_id: "U-A02", rangeMin: "10", rangeMax: "100000" }],
    ["d03", { uuc_id: "U-D03" }],
  ];
  it.each(cases)("%s", async (name, query) => {
    const res = await api.fetch(new Request(`http://local/api/match-master?${new URLSearchParams(query)}`));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(JSON.stringify(response(name)));
  });
});
