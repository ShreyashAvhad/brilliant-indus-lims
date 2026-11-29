// Cloudflare Worker entry. Static files (the built React app in dist/) are
// served by Workers Static Assets; only /api/* reaches this code (see
// run_worker_first in wrangler.jsonc). The API itself is server/api.js.
import { createApi } from "../server/api.js";
import { getSupabase } from "../server/edgeSupabase.js";

const app = createApi({ getSupabase });

export default {
  fetch: app.fetch,
};
