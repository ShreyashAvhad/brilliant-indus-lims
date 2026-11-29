// Supabase client for Cloudflare (Worker and Pages Function). Reads the
// SUPABASE_* variables from the request's env; cached per isolate.
import { createClient } from "@supabase/supabase-js";

let client = null;
let clientFor = "";

function clean(value) {
  return String(value || "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

export function getSupabase(c) {
  const env = c.env || {};
  const url = clean(env.SUPABASE_URL);
  const key = clean(env.SUPABASE_SERVICE_ROLE_KEY) || clean(env.SUPABASE_ANON_KEY);
  if (!url || !key) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_ANON_KEY. Set them in Cloudflare → your Worker → Settings → Variables and Secrets.",
    );
  }
  if (!client || clientFor !== `${url}|${key}`) {
    client = createClient(new URL(url).origin, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    clientFor = `${url}|${key}`;
  }
  return client;
}
