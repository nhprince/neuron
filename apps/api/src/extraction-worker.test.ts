import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { CloudSourceEvent, MemoryCandidateRecord, MemoryItem } from "@neuron/contracts";
import {
  CloudIngestionService,
  CloudMemoryStore,
  accounts,
  connectors,
  extractionJobs,
  extractionRuns,
  memories,
  memoryEvidence,
  memoryRevisions,
  projects,
  sourceMessages,
  type CloudDatabase
} from "@neuron/db";
import type { MemoryModelGateway, MemoryModelInput } from "@neuron/memory-core";
import { drizzle } from "drizzle-orm/pglite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CloudExtractionWorker } from "./extraction-worker.js";

const migrationsUrl = new URL("../../../packages/db/migrations/", import.meta.url);
const NOW = new Date("2026-12-11T13:00:00.000Z");
const runProfile = {
  provider: "synthetic-test",
  model: "deterministic-v1",
  promptVersion: "test.v1",
  schemaVersion: 1
};

function sourceEvent(overrides: Partial<CloudSourceEvent> = {}): CloudSourceEvent {
  return {
    schemaVersion: 1,
    providerId: "codex",
    surface: "cli",
    installationId: "installation-1",
    adapterVersion: "0.1.0",
    providerConversationId: "conversation-1",
    providerMessageId: "message-1",
    idempotencyKey: "event-1",
    contentHash: "d".repeat(64),
    role: "user",
    segments: [{ type: "text", text: "We decided to retain raw source evidence in PostgreSQL." }],
    occurredAt: "2026-12-11T12:59:00.000Z",
    capturedAt: "2026-12-11T12:59:01.000Z",
    ...overrides
  };
}

function candidate(sourceMessageId: string, overrides: Partial<MemoryCandidateRecord> = {}) {
  return {
    schemaVersion: 1,
    kind: "decision",
    scope: { type: "global" },
    title: "Retain raw source evidence",
    content: "The project retains raw source evidence in PostgreSQL.",
    tags: ["decision", "storage"],
    sourceRefs: [sourceMessageId],
    epistemicStatus: "explicit",
    confidence: 0.92,
    sensitivity: "personal",
    ...overrides
  } satisfies MemoryCandidateRecord;
}

describe("CloudExtractionWorker", () => {
  let client: PGlite;
  let db: CloudDatabase;
  let now: Date;
  let idCounter: number;

  beforeEach(async () => {
    client = new PGlite();
    for (const file of (await readdir(migrationsUrl))
      .filter((file) => file.endsWith(".sql"))
      .sort()) {
      await client.exec(await readFile(new URL(file, migrationsUrl), "utf8"));
    }
    db = drizzle(client) as unknown as CloudDatabase;
    now = new Date(NOW);
    idCounter = 0;
    await db.insert(accounts).values({ id: "account-1" });
    await db.insert(connectors).values({
      id: "connector-1",
      accountId: "account-1",
      providerId: "codex",
      surface: "cli",
      installationId: "installation-1",
      adapterVersion: "0.1.0"
    });
    await db.insert(projects).values({ id: "project-1", accountId: "account-1", name: "NEURON" });
  });

  afterEach(async () => {
    await client.close();
  });

  const idFactory = (kind: string) => `${kind}-${++idCounter}`;

  async function ingest(event = sourceEvent()) {
    const ingestion = new CloudIngestionService(db, { idFactory, clock: () => now });
    return ingestion.ingest({ accountId: "account-1", connectorId: "connector-1", event });
  }

  function worker(gateway: MemoryModelGateway) {
    return new CloudExtractionWorker({
      db,
      gateway,
      runProfile,
      workerId: "worker-1",
      idFactory,
      clock: () => now,
      leaseMs: 60_000
    });
  }

  it("atomically stores memory, revision, evidence, run, and job completion", async () => {
    const receipt = await ingest(sourceEvent({ projectHint: { projectId: "project-1" } }));
    const gateway: MemoryModelGateway = {
      extractMemories: async () => [candidate(receipt.sourceMessageId)]
    };

    const outcome = await worker(gateway).runNext();
    expect(outcome).toMatchObject({ status: "completed", accepted: 1, proposed: 0 });
    expect((await worker(gateway).runNext()).status).toBe("idle");

    const storedMemories = await db.select().from(memories);
    const revisions = await db.select().from(memoryRevisions);
    const evidence = await db.select().from(memoryEvidence);
    const jobs = await db.select().from(extractionJobs);
    const runs = await db.select().from(extractionRuns);
    expect(storedMemories).toHaveLength(1);
    expect(storedMemories[0]?.projectId).toBe("project-1");
    expect(revisions).toHaveLength(1);
    expect(revisions[0]?.lifecycle).toBe("active");
    expect(evidence[0]?.sourceMessageId).toBe(receipt.sourceMessageId);
    expect(jobs[0]?.status).toBe("completed");
    expect(runs[0]?.status).toBe("completed");
    expect(runs[0]?.candidateCount).toBe(1);
    expect(await db.select().from(sourceMessages)).toHaveLength(1);
  });

  it("retries a provider failure without duplicating source or memory", async () => {
    const receipt = await ingest();
    const extractMemories = vi.fn<MemoryModelGateway["extractMemories"]>();
    extractMemories.mockRejectedValueOnce(new Error("temporary provider failure"));
    extractMemories.mockResolvedValueOnce([candidate(receipt.sourceMessageId)]);
    const extractionWorker = worker({ extractMemories });

    expect((await extractionWorker.runNext()).status).toBe("retry_scheduled");
    expect(await db.select().from(memories)).toHaveLength(0);
    expect((await db.select().from(extractionJobs))[0]).toMatchObject({
      status: "pending",
      attempts: 1,
      lastErrorCode: "MODEL_EXTRACTION_FAILED"
    });

    now = new Date(now.getTime() + 3_000);
    expect((await extractionWorker.runNext()).status).toBe("completed");
    expect(await db.select().from(sourceMessages)).toHaveLength(1);
    expect(await db.select().from(memories)).toHaveLength(1);
    expect((await db.select().from(extractionJobs))[0]?.attempts).toBe(2);
    const statuses = (await db.select().from(extractionRuns)).map((run) => run.status).sort();
    expect(statuses).toEqual(["completed", "failed"]);
  });

  it("fails terminally without losing raw data or logging provider error content", async () => {
    await ingest();
    await db.update(extractionJobs).set({ maxAttempts: 1 });
    const gateway: MemoryModelGateway = {
      extractMemories: async () => {
        throw new Error("raw sensitive provider response");
      }
    };

    const outcome = await worker(gateway).runNext();
    expect(outcome).toMatchObject({ status: "failed", errorCode: "MODEL_EXTRACTION_FAILED" });
    expect((await db.select().from(extractionJobs))[0]?.lastErrorCode).toBe(
      "MODEL_EXTRACTION_FAILED"
    );
    expect(await db.select().from(sourceMessages)).toHaveLength(1);
    expect(await db.select().from(memories)).toHaveLength(0);
  });

  it("rejects fabricated evidence without committing memory", async () => {
    await ingest();
    const gateway: MemoryModelGateway = {
      extractMemories: async () => [candidate("missing-source-message")]
    };

    const outcome = await worker(gateway).runNext();
    expect(outcome).toMatchObject({
      status: "retry_scheduled",
      errorCode: "INVALID_MODEL_EVIDENCE"
    });
    expect(await db.select().from(memories)).toHaveLength(0);
    expect(await db.select().from(memoryRevisions)).toHaveLength(0);
    expect(await db.select().from(memoryEvidence)).toHaveLength(0);
  });

  it("recovers a stale running job", async () => {
    const receipt = await ingest();
    await db.update(extractionJobs).set({
      status: "running",
      lockedAt: new Date(now.getTime() - 120_000),
      lockedBy: "crashed-worker",
      availableAt: new Date(now.getTime() - 120_000)
    });
    const gateway: MemoryModelGateway = {
      extractMemories: async () => [candidate(receipt.sourceMessageId)]
    };

    expect((await worker(gateway).runNext()).status).toBe("completed");
    expect((await db.select().from(extractionJobs))[0]?.status).toBe("completed");
    expect(await db.select().from(memories)).toHaveLength(1);
  });

  it("does not trust an unknown model-selected project", async () => {
    const receipt = await ingest();
    const gateway: MemoryModelGateway = {
      extractMemories: async () => [
        candidate(receipt.sourceMessageId, {
          scope: { type: "project", projectId: "invented-project" }
        })
      ]
    };

    expect((await worker(gateway).runNext()).status).toBe("completed");
    expect((await db.select().from(memories))[0]?.projectId).toBeNull();
  });

  it("rolls back job and run completion when a memory write fails", async () => {
    const receipt = await ingest(sourceEvent({ projectHint: { projectId: "missing-project" } }));
    const gateway: MemoryModelGateway = {
      extractMemories: async () => [candidate(receipt.sourceMessageId)]
    };

    expect((await worker(gateway).runNext()).status).toBe("retry_scheduled");
    expect((await db.select().from(extractionJobs))[0]?.status).toBe("pending");
    expect((await db.select().from(extractionRuns))[0]?.status).toBe("failed");
    expect(await db.select().from(memories)).toHaveLength(0);
    expect(await db.select().from(memoryRevisions)).toHaveLength(0);
    expect(await db.select().from(memoryEvidence)).toHaveLength(0);
    expect(await db.select().from(sourceMessages)).toHaveLength(1);
  });

  it("refuses to commit memory without the extraction job lock", async () => {
    const receipt = await ingest();
    const proposed = candidate(receipt.sourceMessageId);
    const record: MemoryItem = {
      ...proposed,
      id: "memory-without-lock",
      lifecycle: "active",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      version: 1
    };
    const store = new CloudMemoryStore(db, {
      accountId: "account-1",
      jobId: receipt.extractionJobId as string,
      runId: "missing-run",
      workerId: "worker-1",
      evidenceIdFactory: idFactory,
      clock: () => now
    });

    expect(await store.commitIngestion({ eventKeys: [], memories: [record] })).toBe(false);
    expect(await db.select().from(memories)).toHaveLength(0);
    expect((await db.select().from(extractionJobs))[0]?.status).toBe("pending");
  });
});
