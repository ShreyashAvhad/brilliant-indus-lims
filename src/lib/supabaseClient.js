import { createClient } from "@supabase/supabase-js";

// Public values (the anon/publishable key is meant for browsers). They come from
// Cloudflare → Workers → brilliant-indus-lims → Settings → Builds → Variables in
// production builds, and the local (gitignored) .env in development.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing: sign-in will not work.");
}

export const supabase = createClient(supabaseUrl || "http://localhost", supabaseAnonKey || "missing", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

/** The localStorage key supabase-js keeps the session under. */
export const SESSION_STORAGE_KEY = (() => {
  try {
    return `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
  } catch {
    return "";
  }
})();
