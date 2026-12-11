import "dotenv/config";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { createCloudDatabaseFromPool } from "@neuron/db";
import { Pool } from "pg";
import { CloudExtractionWorker } from "./extraction-worker.js";
import {
  createProductionMemoryModelGateway,
  EXTRACTION_PROMPT_VERSION,
  EXTRACTION_SCHEMA_VERSION
} from "./model-gateway.js";

const connectionString = requiredEnvironment("DATABASE_URL");
const model = requiredEnvironment("EXTRACTION_MODEL");
const pool = new Pool({ connectionString });
const database = createCloudDatabaseFromPool(pool);
const worker = new CloudExtractionWorker({
  db: database.db,
  gateway: createProductionMemoryModelGateway(),
  runProfile: {
    provider: "openai",
    model,
    promptVersion: EXTRACTION_PROMPT_VERSION,
    schemaVersion: EXTRACTION_SCHEMA_VERSION
  },
  workerId: `extraction-${randomUUID()}`,
  idFactory: (kind) => `${kind}-${randomUUID()}`,
  clock: () => new Date()
});

let stopping = false;
async function run() {
  console.info("NEURON extraction worker started");
  while (!stopping) {
    try {
      const outcome = await worker.runNext();
      if (outcome.status === "idle") {
        await delay(2_000);
      } else {
        // Status only: never log source content, model responses, or credentials.
        console.info("Extraction job outcome", { status: outcome.status });
      }
    } catch (error) {
      console.error("Extraction worker iteration failed", {
        name: error instanceof Error ? error.name : "UnknownError"
      });
      await delay(5_000);
    }
  }
}

async function shutdown() {
  stopping = true;
  await pool.end();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
await run();

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
