// Supabase client for Cloudflare (Worker and Pages Function). Reads the
// SUPABASE_* variables from the request's env.
//
// Requests from a signed-in user carry their session token (Authorization:
// Bearer …). Those get a client of their own that forwards the token, so the
// database's row-level security sees who is asking. Clients are never shared
// between requests that carry a token, or one user's token could serve another.
// The service-role key is deliberately not used: it would bypass those rules.
import { createClient } from "@supabase/supabase-js";

let anonClient = null;
let anonClientFor = "";

function clean(value) {
  return String(value || "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

export function getSupabase(c) {
  const env = c.env || {};
  const url = clean(env.SUPABASE_URL);
  const key = clean(env.SUPABASE_ANON_KEY);
  if (!url || !key) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_ANON_KEY. Set them in Cloudflare → your Worker → Settings → Variables and Secrets.",
    );
  }
  const origin = new URL(url).origin;
  const auth = c.req.header("Authorization");
  if (auth && /^Bearer\s+\S+/i.test(auth)) {
    return createClient(origin, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: auth } },
    });
  }
  if (!anonClient || anonClientFor !== `${url}|${key}`) {
    anonClient = createClient(origin, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    anonClientFor = `${url}|${key}`;
  }
  return anonClient;
}
