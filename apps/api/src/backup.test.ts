import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import {
  connectors,
  connectorCredentials,
  contextDeliveries,
  conversationProjects,
  conversations,
  extractionRuns,
  memories,
  memoryEvidence,
  memoryRevisions,
  projects,
  sourceMessages,
  type CloudBackup,
  type CloudDatabase
} from "@neuron/db";
import { getMigrations } from "better-auth/db/migration";
import { drizzle } from "drizzle-orm/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBetterAuth, type BetterAuth } from "./auth.js";
import { createCloudApp, type CloudAppType } from "./cloud-app.js";

const migrationsUrl = new URL("../../../packages/db/migrations/", import.meta.url);
const NOW = new Date("2026-12-16T12:00:00.000Z");

describe("cloud backup and restore", () => {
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
      secretFactory: () => "nrn_conn_backup-secret",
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
    await db.insert(projects).values({
      id: "project-1",
      accountId: ownerAccount,
      name: "NEURON",
      workspacePath: "/workspace/neuron"
    });
    await db.insert(connectors).values({
      id: "connector-1",
      accountId: ownerAccount,
      providerId: "codex",
      surface: "cli",
      installationId: "installation-1",
      adapterVersion: "0.1.0",
      status: "active",
      captureCapability: "automatic",
      retrievalCapability: "automatic"
    });
    await db.insert(connectorCredentials).values({
      id: "credential-1",
      accountId: ownerAccount,
      connectorId: "connector-1",
      secretHash: "secret-hash-never-export",
      scopes: ["capture:write"]
    });
    await db.insert(conversations).values({
      id: "conversation-1",
      accountId: ownerAccount,
      connectorId: "connector-1",
      providerConversationId: "provider-conversation-1",
      title: "Synthetic project",
      projectHint: { projectId: "project-1" },
      lastMessageAt: NOW
    });
    await db.insert(conversationProjects).values({
      accountId: ownerAccount,
      conversationId: "conversation-1",
      projectId: "project-1",
      assignedBy: "connector"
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
    await db.insert(memories).values({
      id: "memory-1",
      accountId: ownerAccount,
      projectId: "project-1",
      kind: "decision",
      currentVersion: 1,
      createdAt: NOW,
      updatedAt: NOW
    });
    await db.insert(extractionRuns).values({
      id: "run-1",
      accountId: ownerAccount,
      provider: "synthetic",
      model: "test-v1",
      promptVersion: "test.v1",
      schemaVersion: 1,
      status: "completed",
      sourceMessageCount: 1,
      candidateCount: 1,
      startedAt: NOW,
      completedAt: NOW
    });
    await db.insert(memoryRevisions).values({
      accountId: ownerAccount,
      memoryId: "memory-1",
      version: 1,
      title: "PostgreSQL decision",
      content: "NEURON uses PostgreSQL for canonical memory.",
      tags: ["postgresql"],
      epistemicStatus: "explicit",
      confidence: 0.95,
      sensitivity: "personal",
      lifecycle: "active",
      extractionRunId: "run-1",
      createdAt: NOW
    });
    await db.insert(memoryEvidence).values({
      id: "evidence-1",
      accountId: ownerAccount,
      memoryId: "memory-1",
      memoryVersion: 1,
      sourceMessageId: "source-1",
      createdAt: NOW
    });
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

  it("exports open data and restores it idempotently without secrets", async () => {
    const cookie = await signUp();
    const ownerAccount = await accountId(cookie);
    await seed(ownerAccount);

    const exported = await app.request("/v1/backup", { headers: { cookie } });
    expect(exported.status).toBe(200);
    expect(exported.headers.get("content-disposition")).toContain("attachment");
    const backup = (await exported.json()) as CloudBackup;
    expect(backup.kind).toBe("neuron-cloud-backup");
    expect(backup.accountId).toBe(ownerAccount);
    expect(backup.data.sourceMessages[0]?.textContent).toBe("We decided to use PostgreSQL.");
    expect(JSON.stringify(backup)).not.toContain("secret-hash-never-export");
    expect(JSON.stringify(backup)).not.toContain("connectorCredentials");

    await client.exec(
      "TRUNCATE memory_evidence, memory_revisions, memories, source_messages, extraction_runs, context_deliveries, conversation_projects, conversations, connector_credentials, connectors, projects CASCADE"
    );
    const restored = await app.request("/v1/backup/restore", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(backup)
    });
    expect(restored.status).toBe(200);
    expect((await restored.json()) as { inserted: number }).toMatchObject({ inserted: 10 });

    expect(await db.select().from(sourceMessages)).toHaveLength(1);
    expect(await db.select().from(memoryRevisions)).toHaveLength(1);
    expect(await db.select().from(memoryEvidence)).toHaveLength(1);
    expect(await db.select().from(conversationProjects)).toHaveLength(1);
    expect(await db.select().from(contextDeliveries)).toHaveLength(1);
    expect(await db.select().from(extractionRuns)).toHaveLength(1);
    expect((await db.select().from(connectors))[0]?.status).toBe("paused");

    const secondRestore = await app.request("/v1/backup/restore", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(backup)
    });
    expect(secondRestore.status).toBe(200);
    expect((await secondRestore.json()) as { inserted: number }).toMatchObject({ inserted: 0 });

    const evidence = await app.request("/v1/memories/memory-1/evidence?version=1", {
      headers: { cookie }
    });
    expect(evidence.status).toBe(200);
  });

  it("rejects another account's backup", async () => {
    const cookie = await signUp();
    const ownerAccount = await accountId(cookie);
    await seed(ownerAccount);
    const backup = (await (
      await app.request("/v1/backup", { headers: { cookie } })
    ).json()) as CloudBackup;
    const otherCookie = await signUp("other@example.test");

    const response = await app.request("/v1/backup/restore", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: otherCookie },
      body: JSON.stringify(backup)
    });
    expect(response.status).toBe(403);
  });

  it("rejects malformed backups and requires authentication", async () => {
    expect((await app.request("/v1/backup")).status).toBe(401);
    const cookie = await signUp();
    const response = await app.request("/v1/backup/restore", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ schemaVersion: 1, kind: "not-a-backup" })
    });
    expect(response.status).toBe(400);
  });
});
