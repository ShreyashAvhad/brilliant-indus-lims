// Cloudflare Pages Function: serves every /api/* request with the shared API
// in server/api.js. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY under
// Pages → Settings → Variables and Secrets (mark the key as a secret).
import { handle } from "hono/cloudflare-pages";
import { createClient } from "@supabase/supabase-js";
import api from "../../server/api.js";

let client = null;
let clientFor = "";

function clean(value) {
  return String(value || "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

function getSupabase(c) {
  const url = clean(c.env.SUPABASE_URL);
  const key = clean(c.env.SUPABASE_SERVICE_ROLE_KEY) || clean(c.env.SUPABASE_ANON_KEY);
  if (!url || !key) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Set them in Cloudflare Pages → Settings → Variables and Secrets.",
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

const app = api.createApi({ getSupabase });

export const onRequest = handle(app);
