import { describe, expect, it } from "vitest";
import { createApi } from "./api.js";

// A stand-in for the user's Supabase client that applies the same rules as the
// database (DB-units/policies/companies_add_delete.sql): any active staff member
// may insert a company; only Lab Managers and Admins may delete one. Like
// PostgREST under RLS, a refused delete is not an error, it just matches no rows.
function fakeDb(access, companies) {
  const rows = companies.map((c) => ({ ...c }));
  const active = Boolean(access && access.active !== false);
  const mayDelete = active && (access.roles || []).some((r) => r === "LAB_MANAGER" || r === "ADMIN");
  const result = (data, error = null) => Promise.resolve({ data, error });

  return {
    rows,
    rpc(name) {
      if (name === "my_access") return result(access);
      if (name === "next_entity_id") return result(`C${100 + rows.length + 1}`);
      return result(null, { code: "PGRST202", message: "missing" });
    },
    from(table) {
      expect(table).toBe("companies");
      let mode = "select";
      let payload = null;
      let idFilter = null;
      let single = null;
      const builder = {
        select: () => builder,
        insert: (row) => ((mode = "insert"), (payload = row), builder),
        delete: () => ((mode = "delete"), builder),
        eq: (col, value) => ((idFilter = value), builder),
        order: () => builder,
        single: () => ((single = "one"), builder),
        maybeSingle: () => ((single = "maybe"), builder),
        then(resolve, reject) {
          let out;
          if (mode === "insert") {
            out = active
              ? (rows.push(payload), { data: payload, error: null })
              : { data: null, error: { code: "42501", message: "new row violates row-level security policy" } };
          } else if (mode === "delete") {
            const hit = mayDelete ? rows.filter((r) => r.id === idFilter) : [];
            for (const r of hit) rows.splice(rows.indexOf(r), 1);
            out = { data: hit.map((r) => ({ id: r.id })), error: null };
          } else {
            const visible = active ? rows.filter((r) => idFilter == null || r.id === idFilter) : [];
            out = { data: single ? (visible[0] ?? null) : visible, error: null };
          }
          return Promise.resolve(out).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

const staff = (role) => ({ id: "u1", active: true, roles: [role], permissions: [] });
const seed = () => [
  { id: "C101", name: "Acme", address: "Thane" },
  { id: "C102", name: "Beta", address: "Pune" },
];

async function call(db, method, path, body) {
  const api = createApi({ getSupabase: () => db });
  const init = { method, headers: { "content-type": "application/json" } };
  if (body) init.body = JSON.stringify(body);
  const res = await api.fetch(new Request(`http://x${path}`, init));
  return { status: res.status, body: await res.json() };
}

describe("companies: add for all staff, delete for managers and admins", () => {
  it.each(["TECHNICIAN", "QA_REVIEWER", "LAB_MANAGER", "ADMIN"])("%s can add a company", async (role) => {
    const db = fakeDb(staff(role), seed());
    const res = await call(db, "POST", "/api/companies", { name: "Gamma", address: "Nashik" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: "Gamma", address: "Nashik" });
    expect(db.rows).toHaveLength(3);
  });

  it.each(["LAB_MANAGER", "ADMIN"])("%s can delete a company", async (role) => {
    const db = fakeDb(staff(role), seed());
    const res = await call(db, "DELETE", "/api/companies/C101");
    expect(res).toEqual({ status: 200, body: { id: "C101", deleted: true } });
    expect(db.rows.map((r) => r.id)).toEqual(["C102"]);
  });

  it.each(["TECHNICIAN", "QA_REVIEWER"])("%s can't delete a company", async (role) => {
    const db = fakeDb(staff(role), seed());
    const res = await call(db, "DELETE", "/api/companies/C101");
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/Lab Managers and Admins/);
    expect(db.rows).toHaveLength(2);
  });

  it("someone with several roles can delete if one of them is Lab Manager", async () => {
    const db = fakeDb({ active: true, roles: ["TECHNICIAN", "LAB_MANAGER"] }, seed());
    expect((await call(db, "DELETE", "/api/companies/C102")).status).toBe(200);
  });

  it("a deactivated admin or a signed-out request can't delete", async () => {
    expect((await call(fakeDb({ active: false, roles: ["ADMIN"] }, seed()), "DELETE", "/api/companies/C101")).status).toBe(403);
    expect((await call(fakeDb(null, seed()), "DELETE", "/api/companies/C101")).status).toBe(403);
  });

  it("deleting a company that isn't there says so", async () => {
    const res = await call(fakeDb(staff("ADMIN"), seed()), "DELETE", "/api/companies/C999");
    expect(res.status).toBe(404);
  });

  it("if the database still refuses (rules not applied yet), the answer is 403, not success", async () => {
    // my_access says Admin, but the database has no delete rule yet, so nothing is deleted.
    const db = fakeDb(staff("ADMIN"), seed());
    const realFrom = db.from.bind(db);
    db.from = (table) => {
      const b = realFrom(table);
      const del = b.delete;
      b.delete = () => {
        del();
        b.then = (resolve) => Promise.resolve({ data: [], error: null }).then(resolve);
        b.select = () => b;
        b.eq = () => b;
        return b;
      };
      return b;
    };
    const res = await call(db, "DELETE", "/api/companies/C101");
    expect(res.status).toBe(403);
    expect(db.rows).toHaveLength(2);
  });
});
