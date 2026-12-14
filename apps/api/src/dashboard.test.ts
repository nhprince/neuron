import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import {
  connectors,
  contextDeliveries,
  conversations,
  extractionJobs,
  memories,
  memoryEvidence,
  memoryRevisions,
  projects,
  sourceMessages,
  type CloudDatabase
} from "@neuron/db";
import { getMigrations } from "better-auth/db/migration";
import { drizzle } from "drizzle-orm/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBetterAuth, type BetterAuth } from "./auth.js";
import { createCloudApp, type CloudAppType } from "./cloud-app.js";

const migrationsUrl = new URL("../../../packages/db/migrations/", import.meta.url);
const NOW = new Date("2026-12-14T12:00:00.000Z");

describe("cloud dashboard", () => {
  let client: PGlite;
  let app: CloudAppType;
  let db: CloudDatabase;

  beforeEach(async () => {
    client = new PGlite();
    for (const file of (await readdir(migrationsUrl))
      .filter((file) => file.endsWith(".sql"))
      .sort()) {
      await client.exec(await readFile(new URL(file, migrationsUrl), "utf8"));
    }
    const kysely = new Kysely<unknown>({ dialect: new PGliteDialect({ pglite: client }) });
    const auth: BetterAuth = createBetterAuth({
      database: { db: kysely, type: "postgres" },
      secret: "test-only-secret-with-at-least-32-characters",
      baseURL: "http://neuron.test"
    });
    const { runMigrations } = await getMigrations(auth.options);
    await runMigrations();
    db = drizzle(client) as unknown as CloudDatabase;
    app = createCloudApp({
      auth,
      db,
      idFactory: (kind) => `${kind}-synthetic`,
      secretFactory: () => "nrn_conn_dashboard-secret",
      clock: () => NOW
    });
  }, 30_000);

  afterEach(async () => {
    await client.close();
  });

  async function signUp(email = "owner@example.test") {
    const response = await app.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Synthetic Owner", email, password: "correct-horse-123" })
    });
    expect(response.status).toBe(200);
    return response.headers.get("set-cookie")?.split(";")[0] as string;
  }

  async function accountId(cookie: string) {
    const response = await app.request("/v1/account", { headers: { cookie } });
    return ((await response.json()) as { accountId: string }).accountId;
  }

  async function seed(ownerAccount: string) {
    await db.insert(projects).values([
      {
        id: "project-1",
        accountId: ownerAccount,
        name: "NEURON",
        workspacePath: "/workspace/neuron"
      },
      { id: "project-2", accountId: ownerAccount, name: "Other" }
    ]);
    await db.insert(connectors).values({
      id: "connector-1",
      accountId: ownerAccount,
      providerId: "codex",
      surface: "cli",
      installationId: "installation-1",
      adapterVersion: "0.1.0",
      captureCapability: "automatic",
      retrievalCapability: "automatic"
    });
    await db.insert(conversations).values({
      id: "conversation-1",
      accountId: ownerAccount,
      connectorId: "connector-1",
      providerConversationId: "provider-conversation-1",
      title: "Synthetic project discussion",
      lastMessageAt: NOW
    });
    await db.insert(sourceMessages).values({
      id: "source-1",
      accountId: ownerAccount,
      conversationId: "conversation-1",
      connectorId: "connector-1",
      providerMessageId: "message-1",
      idempotencyKey: "event-1",
      contentHash: "a".repeat(64),
      role: "user",
      segments: [{ type: "text", text: "We decided to use PostgreSQL." }],
      textContent: "We decided to use PostgreSQL.",
      occurredAt: NOW,
      capturedAt: NOW,
      adapterVersion: "0.1.0",
      createdAt: NOW
    });
    await db.insert(memories).values([
      {
        id: "memory-1",
        accountId: ownerAccount,
        projectId: "project-1",
        kind: "decision",
        currentVersion: 1,
        createdAt: NOW,
        updatedAt: NOW
      },
      {
        id: "memory-2",
        accountId: ownerAccount,
        projectId: null,
        kind: "preference",
        currentVersion: 1,
        createdAt: NOW,
        updatedAt: NOW
      }
    ]);
    await db.insert(memoryRevisions).values([
      {
        accountId: ownerAccount,
        memoryId: "memory-1",
        version: 1,
        title: "PostgreSQL decision",
        content: "NEURON uses PostgreSQL for canonical memory.",
        tags: ["postgresql", "architecture"],
        epistemicStatus: "explicit",
        confidence: 0.95,
        sensitivity: "personal",
        lifecycle: "active",
        createdAt: NOW
      },
      {
        accountId: ownerAccount,
        memoryId: "memory-2",
        version: 1,
        title: "Prefer calm UI",
        content: "The interface should remain calm and functional.",
        tags: ["design"],
        epistemicStatus: "inferred",
        confidence: 0.6,
        sensitivity: "personal",
        lifecycle: "candidate",
        createdAt: NOW
      }
    ]);
    await db.insert(memoryEvidence).values([
      {
        id: "evidence-1",
        accountId: ownerAccount,
        memoryId: "memory-1",
        memoryVersion: 1,
        sourceMessageId: "source-1",
        createdAt: NOW
      },
      {
        id: "evidence-2",
        accountId: ownerAccount,
        memoryId: "memory-2",
        memoryVersion: 1,
        sourceMessageId: "source-1",
        createdAt: NOW
      }
    ]);
    await db.insert(sourceMessages).values({
      id: "source-2",
      accountId: ownerAccount,
      conversationId: "conversation-1",
      connectorId: "connector-1",
      providerMessageId: "message-2",
      idempotencyKey: "event-2",
      contentHash: "b".repeat(64),
      role: "assistant",
      segments: [{ type: "text", text: "Extraction failed safely." }],
      textContent: "Extraction failed safely.",
      occurredAt: NOW,
      capturedAt: NOW,
      adapterVersion: "0.1.0",
      createdAt: NOW
    });
    await db.insert(extractionJobs).values([
      {
        id: "job-pending",
        accountId: ownerAccount,
        sourceMessageId: "source-1",
        status: "pending",
        availableAt: NOW
      },
      {
        id: "job-failed",
        accountId: ownerAccount,
        sourceMessageId: "source-2",
        status: "failed",
        availableAt: NOW,
        lastErrorCode: "MODEL_EXTRACTION_FAILED"
      }
    ]);
    await db.insert(contextDeliveries).values({
      id: "delivery-1",
      accountId: ownerAccount,
      connectorId: "connector-1",
      projectId: "project-1",
      query: "PostgreSQL architecture",
      allowedSensitivities: ["personal"],
      includeInferred: false,
      includeRecentSources: true,
      maxTokens: 1000,
      maxItems: 5,
      memoryIds: ["memory-1"],
      recentSourceIds: ["source-1"],
      estimatedTokens: 100,
      omittedItems: 0,
      omittedSources: 0,
      createdAt: NOW
    });
  }

  it("returns real overview counts and project memory totals", async () => {
    const cookie = await signUp();
    const ownerAccount = await accountId(cookie);
    await seed(ownerAccount);

    const overview = await app.request("/v1/dashboard/overview", { headers: { cookie } });
    expect(overview.status).toBe(200);
    expect((await overview.json()) as Record<string, unknown>).toMatchObject({
      memoryCount: 2,
      candidateCount: 1,
      projectCount: 2,
      connectorCount: 1,
      pendingExtractionJobs: 1,
      failedExtractionJobs: 1
    });

    const response = await app.request("/v1/dashboard/projects", { headers: { cookie } });
    const body = (await response.json()) as {
      projects: { id: string; memoryCount: number }[];
    };
    expect(body.projects).toMatchObject([
      { id: "project-1", memoryCount: 1 },
      { id: "project-2", memoryCount: 0 }
    ]);
  });

  it("filters memories and returns source evidence only for the owner", async () => {
    const cookie = await signUp();
    const ownerAccount = await accountId(cookie);
    await seed(ownerAccount);

    const filtered = await app.request(
      "/v1/memories?query=postgres&kind=decision&projectId=project-1",
      { headers: { cookie } }
    );
    const body = (await filtered.json()) as { memories: { id: string }[] };
    expect(body.memories.map((memory) => memory.id)).toEqual(["memory-1"]);

    const evidence = await app.request("/v1/memories/memory-1/evidence?version=1", {
      headers: { cookie }
    });
    expect(evidence.status).toBe(200);
    expect((await evidence.json()) as { evidence: { content: string }[] }).toEqual({
      schemaVersion: 1,
      evidence: [
        {
          sourceMessageId: "source-1",
          role: "user",
          content: "We decided to use PostgreSQL.",
          occurredAt: NOW.toISOString(),
          conversationId: "conversation-1",
          sourceUri: null
        }
      ]
    });

    const secondCookie = await signUp("second@example.test");
    const otherMemories = await app.request("/v1/memories", {
      headers: { cookie: secondCookie }
    });
    expect((await otherMemories.json()) as { memories: unknown[] }).toEqual({
      schemaVersion: 1,
      memories: []
    });
    expect(
      (
        await app.request("/v1/memories/memory-1/evidence?version=1", {
          headers: { cookie: secondCookie }
        })
      ).status
    ).toBe(404);
  });

  it("serves a project dossier and actual delivery activity", async () => {
    const cookie = await signUp();
    const ownerAccount = await accountId(cookie);
    await seed(ownerAccount);

    const dossierResponse = await app.request("/v1/dashboard/projects/project-1/dossier", {
      headers: { cookie }
    });
    expect(dossierResponse.status).toBe(200);
    const dossier = (await dossierResponse.json()) as {
      dossier: { decisions: { id: string }[]; sourceMemoryCount: number };
    };
    expect(dossier.dossier.decisions.map((item) => item.id)).toEqual(["memory-1"]);
    expect(dossier.dossier.sourceMemoryCount).toBe(1);

    const deliveries = await app.request("/v1/context-deliveries", { headers: { cookie } });
    expect((await deliveries.json()) as { deliveries: { query: string }[] }).toEqual({
      schemaVersion: 1,
      deliveries: [
        expect.objectContaining({
          query: "PostgreSQL architecture",
          memoryIds: ["memory-1"],
          recentSourceIds: ["source-1"]
        })
      ]
    });
  });

  it("requires a session and validates memory filters", async () => {
    expect((await app.request("/v1/dashboard/overview")).status).toBe(401);
    expect((await app.request("/v1/memories")).status).toBe(401);
    expect((await app.request("/v1/context-deliveries")).status).toBe(401);

    const cookie = await signUp();
    expect((await app.request("/v1/memories?kind=invented", { headers: { cookie } })).status).toBe(
      400
    );
  });
});
