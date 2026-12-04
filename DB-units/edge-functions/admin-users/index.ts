// Supabase Edge Function: staff account management.
// Deployed to the project as "admin-users". Supabase provides SUPABASE_URL,
// SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY to it automatically, so the
// service key never leaves Supabase.
//
// POST { action, ... } with the caller's session token (supabase.functions.invoke).
//   change_own_password { password }               any active staff member
//   list                                           manage_staff
//   create { email, full_name, roles, password }   manage_staff
//   update { user_id, full_name?, roles? }         manage_staff
//   set_active { user_id, active }                 manage_staff
//   reset_password { user_id, password }           manage_staff
//   set_force_reset { user_id, force }             manage_staff
//   resend_confirmation { user_id, redirect_to? }  manage_staff
//
// New accounts must confirm their email before their first sign-in: they are created
// unconfirmed and sent Supabase's "Confirm signup" email. Delivery to addresses outside
// the Supabase team needs custom SMTP (Supabase → Authentication → Emails → SMTP).
import { createClient } from "npm:@supabase/supabase-js@2";

const ROLES = ["TECHNICIAN", "QA_REVIEWER", "LAB_MANAGER", "ADMIN"];
const MIN_PASSWORD = 12;
const BAN_FOREVER = "876000h"; // 100 years: Supabase's way to block sign-in

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function checkPassword(password: unknown): string {
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters.`);
  }
  return password;
}

function checkRoles(roles: unknown): string[] {
  if (!Array.isArray(roles) || roles.length === 0) throw new HttpError(400, "Pick at least one role.");
  const clean = [...new Set(roles.map(String))];
  const bad = clean.filter((r) => !ROLES.includes(r));
  if (bad.length) throw new HttpError(400, `Unknown role: ${bad.join(", ")}`);
  return clean;
}

async function caller(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Sign in first.");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Your session has expired. Sign in again.");
  const { data: profile } = await admin.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
  if (!profile || !profile.active) throw new HttpError(403, "This account is not active.");
  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", profile.id);
  const roles = (roleRows || []).map((r) => r.role);
  const { data: permRows } = roles.length
    ? await admin.from("role_permissions").select("permission").in("role", roles)
    : { data: [] };
  const permissions = new Set((permRows || []).map((p) => p.permission));
  return { profile, permissions };
}

async function activeAdminIds(): Promise<string[]> {
  const { data, error } = await admin
    .from("user_roles")
    .select("user_id, profiles!inner(active)")
    .eq("role", "ADMIN")
    .eq("profiles.active", true);
  if (error) throw error;
  return (data || []).map((r) => r.user_id);
}

async function ensureNotLastAdmin(userId: string, message: string) {
  const admins = await activeAdminIds();
  if (admins.length === 1 && admins[0] === userId) throw new HttpError(400, message);
}

async function setRoles(userId: string, roles: string[]) {
  const { error: delError } = await admin.from("user_roles").delete().eq("user_id", userId);
  if (delError) throw delError;
  const { error } = await admin.from("user_roles").insert(roles.map((role) => ({ user_id: userId, role })));
  if (error) throw error;
}

async function sendConfirmation(email: string, redirectTo?: string) {
  const { error } = await admin.auth.resend({
    type: "signup",
    email,
    options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
  });
  if (error) throw new HttpError(400, `Couldn't send the confirmation email: ${error.message}`);
}

function redirectTarget(value: unknown): string | undefined {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" || url.hostname === "localhost" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

async function listStaff() {
  const { data: profiles, error } = await admin.from("profiles").select("*").order("created_at");
  if (error) throw error;
  const { data: roleRows } = await admin.from("user_roles").select("user_id, role");
  const lastSignIn = new Map<string, string | null>();
  const confirmedAt = new Map<string, string | null>();
  for (let page = 1; ; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    for (const u of data?.users || []) {
      lastSignIn.set(u.id, u.last_sign_in_at ?? null);
      confirmedAt.set(u.id, u.email_confirmed_at ?? null);
    }
    if (!data || data.users.length < 1000) break;
  }
  return profiles.map((p) => ({
    ...p,
    roles: (roleRows || []).filter((r) => r.user_id === p.id).map((r) => r.role).sort(),
    last_sign_in_at: lastSignIn.get(p.id) ?? null,
    email_confirmed_at: confirmedAt.get(p.id) ?? null,
  }));
}

async function handle(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { profile: me, permissions } = await caller(req);

  if (body.action === "change_own_password") {
    const password = checkPassword(body.password);
    const { error } = await admin.auth.admin.updateUserById(me.id, { password });
    if (error) throw new HttpError(400, error.message);
    await admin.from("profiles").update({ must_change_password: false }).eq("id", me.id);
    return { ok: true };
  }

  if (!permissions.has("manage_staff")) throw new HttpError(403, "Only admins can manage staff.");

  switch (body.action) {
    case "list":
      return { staff: await listStaff() };

    case "create": {
      const email = String(body.email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
      const roles = checkRoles(body.roles);
      const password = checkPassword(body.password);
      const fullName = String(body.full_name || "").trim();
      const forceReset = body.force_reset !== false;
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: false,
        user_metadata: { full_name: fullName },
      });
      if (error) {
        const exists = /already (been )?registered|exists/i.test(error.message);
        throw new HttpError(400, exists ? "Someone with this email already has an account." : error.message);
      }
      const userId = data.user.id;
      const { error: pError } = await admin.from("profiles").insert({
        id: userId,
        email,
        full_name: fullName,
        must_change_password: forceReset,
        created_by: me.id,
      });
      if (pError) {
        await admin.auth.admin.deleteUser(userId);
        throw pError;
      }
      await setRoles(userId, roles);
      try {
        await sendConfirmation(email, redirectTarget(body.redirect_to));
        return { ok: true, id: userId, confirmation_sent: true };
      } catch (err) {
        return { ok: true, id: userId, confirmation_sent: false, warning: (err as Error).message };
      }
    }

    case "update": {
      const userId = String(body.user_id || "");
      if (body.roles !== undefined) {
        const roles = checkRoles(body.roles);
        if (!roles.includes("ADMIN")) {
          await ensureNotLastAdmin(userId, "This is the last admin. Make someone else an admin first.");
        }
        await setRoles(userId, roles);
      }
      if (body.full_name !== undefined) {
        await admin.from("profiles").update({ full_name: String(body.full_name).trim() }).eq("id", userId);
      }
      return { ok: true };
    }

    case "set_active": {
      const userId = String(body.user_id || "");
      const active = body.active === true;
      if (!active) {
        if (userId === me.id) throw new HttpError(400, "You can't deactivate your own account.");
        await ensureNotLastAdmin(userId, "This is the last admin. Make someone else an admin first.");
      }
      const { error } = await admin.auth.admin.updateUserById(userId, {
        ban_duration: active ? "none" : BAN_FOREVER,
      });
      if (error) throw new HttpError(400, error.message);
      await admin.from("profiles").update({ active }).eq("id", userId);
      return { ok: true };
    }

    case "reset_password": {
      const userId = String(body.user_id || "");
      const password = checkPassword(body.password);
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) throw new HttpError(400, error.message);
      await admin.from("profiles").update({ must_change_password: true }).eq("id", userId);
      return { ok: true };
    }

    case "set_force_reset": {
      const userId = String(body.user_id || "");
      const { error } = await admin
        .from("profiles")
        .update({ must_change_password: body.force === true })
        .eq("id", userId);
      if (error) throw error;
      return { ok: true };
    }

    case "resend_confirmation": {
      const userId = String(body.user_id || "");
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error || !data.user) throw new HttpError(404, "No such account.");
      if (data.user.email_confirmed_at) throw new HttpError(400, "This email address is already confirmed.");
      await sendConfirmation(data.user.email!, redirectTarget(body.redirect_to));
      return { ok: true };
    }

    default:
      throw new HttpError(400, "Unknown action.");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    return json(await handle(req));
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    console.error(err);
    return json({ error: err instanceof Error ? err.message : "Something went wrong." }, status);
  }
});
