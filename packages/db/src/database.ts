import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { CloudDatabase } from "./ingestion.js";

export interface CloudDatabaseHandle {
  db: CloudDatabase;
  pool: Pool;
  close(): Promise<void>;
}

/** Standard Node PostgreSQL adapter used by the cloud API and worker. */
export function createCloudDatabase(connectionString: string): CloudDatabaseHandle {
  return createCloudDatabaseFromPool(new Pool({ connectionString }));
}

/** Share a pool with Better Auth instead of opening two pools per API process. */
export function createCloudDatabaseFromPool(pool: Pool): CloudDatabaseHandle {
  return {
    db: drizzle(pool),
    pool,
    close: () => pool.end()
  };
}
