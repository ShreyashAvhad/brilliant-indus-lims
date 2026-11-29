// Cloudflare Pages Function (only used if the project is deployed as a Pages
// project instead of a Worker). Serves /api/* with the shared API.
import { handle } from "hono/cloudflare-pages";
import api from "../../server/api.js";
import { getSupabase } from "../../server/edgeSupabase.mjs";

export const onRequest = handle(api.createApi({ getSupabase }));
