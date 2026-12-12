import "dotenv/config";
import { getMigrations } from "better-auth/db/migration";
import { createProductionAuth } from "./auth.js";

const { auth, pool } = createProductionAuth();
try {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  await runMigrations();
  console.info("Better Auth migrations completed", {
    createdTables: toBeCreated.map((table) => table.table),
    changedTables: toBeAdded.map((table) => table.table)
  });
} finally {
  await pool.end();
}
