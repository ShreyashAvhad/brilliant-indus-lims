// `npm run check:offline`: runs every lookup the app can make against live
// Supabase and against the offline copy (same API code) and reports any
// difference. Run it after changing server/api.js or server/localSupabase.js.
import supabase from "./supabaseClient.js";
import { createApi } from "./api.js";
import { createLocalSupabase } from "./localSupabase.js";

const live = createApi({ getSupabase: () => supabase });
const snap = await (await live.fetch(new Request("http://x/api/sync"))).json();
const local = createApi({ getSupabase: () => createLocalSupabase(() => snap.tables) });

const t = snap.tables;
const paths = new Set(["/api/companies", "/api/instruments", "/api/masters", "/api/match-master", "/api/companies/NOPE", "/api/instruments/zzz", "/api/masters/NOPE", "/api/match-master?uuc_id=NOPE"]);
for (const c of t.companies) paths.add(`/api/companies/${encodeURIComponent(c.id)}`);
for (const m of t.master_fullnfinal) paths.add(`/api/masters/${encodeURIComponent(m.id)}`);
const ids = new Set(t.uuc_registry.map((r) => r.id));
for (const r of t.uuc_final) if (r.remark) ids.add(r.remark);
for (const r of t.uuc_registry) { paths.add(`/api/instruments/${encodeURIComponent(r.id)}`); if (r.description) paths.add(`/api/instruments/${encodeURIComponent(r.description)}`); paths.add(`/api/instruments/${encodeURIComponent(String(r.id).toLowerCase())}`); }
for (const r of t.uuc_final) { const d = r["Description of UUC"]; if (d) paths.add(`/api/instruments/${encodeURIComponent(d.slice(0, 8))}`); }
for (const id of ids) {
  const q = (o) => paths.add(`/api/match-master?${new URLSearchParams({ uuc_id: id, ...o })}`);
  q({});
  const rows = t.uuc_final.filter((r) => r.remark === id || r.uuc_id === id);
  for (const r of rows) {
    const lo = r["Range Min"], hi = r["Range Max"];
    if (hi != null) { q({ rangeMin: lo ?? 0, rangeMax: hi }); q({ rangeMin: lo ?? 0, rangeMax: Number(hi) / 2 }); q({ rangeMin: 0, rangeMax: Number(hi) * 3 }); }
  }
  q({ rangeMin: -1, rangeMax: 10 }); q({ rangeMin: 0, rangeMax: 1000000 });
}
let same = 0, diff = 0;
for (const p of paths) {
  const a = await live.fetch(new Request("http://x" + p)); const b = await local.fetch(new Request("http://x" + p));
  const [ta, tb] = [await a.text(), await b.text()];
  if (a.status === b.status && ta === tb) same++; else { diff++; if (diff <= 8) console.log("DIFF", p, a.status, b.status, "\n  live :", ta.slice(0, 220), "\n  local:", tb.slice(0, 220)); }
}
console.log(`checked ${paths.size}: same ${same}, different ${diff}`);
process.exit(0);
