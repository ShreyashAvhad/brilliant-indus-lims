// Local API server for development (`npm run server` / `npm start`).
// The routes live in server/api.js and are shared with Cloudflare Pages
// Functions (functions/api/[[route]].js), so production runs the same code.
const { serve } = require("@hono/node-server");
const supabase = require("./supabaseClient");
const { createApi } = require("./api");

const app = createApi({ getSupabase: () => supabase });

const PORT = Number(process.env.PORT) || 3001;
const server = serve({ fetch: app.fetch, port: PORT });

server.on("listening", () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `Port ${PORT} is already in use. Stop the other process using that port and try again.`,
    );
  } else {
    console.error("Failed to start server:", err);
  }
  process.exit(1);
});
