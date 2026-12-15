import "dotenv/config";
import { serve } from "@hono/node-server";
import { createCloudDatabaseFromPool } from "@neuron/db";
import { createProductionAuth } from "./auth.js";
import { createCloudApp } from "./cloud-app.js";

const port = Number.parseInt(process.env.PORT ?? "8787", 10);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port between 1 and 65535.");
}

const { auth, pool, mcpResource } = createProductionAuth();
const database = createCloudDatabaseFromPool(pool);
const app = createCloudApp({
  auth,
  db: database.db,
  mcpResource,
  trustProxy: process.env.TRUST_PROXY === "true",
  webDistDir: process.env.WEB_DIST_DIR ?? "apps/web/dist"
});

serve(
  {
    fetch: app.fetch,
    hostname: "0.0.0.0",
    port
  },
  (info) => {
    console.info(`NEURON Cloud API listening on http://localhost:${info.port}`);
  }
);
