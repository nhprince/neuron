import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { CloudSourceEvent, MemoryKind, Sensitivity } from "@neuron/contracts";
import {
  contextDeliveries,
  memories,
  memoryEvidence,
  memoryRevisions,
  projects,
  type CloudDatabase
} from "@neuron/db";
import { getMigrations } from "better-auth/db/migration";
import { drizzle } from "drizzle-orm/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBetterAuth, type BetterAuth } from "./auth.js";
import { createCloudApp, type CloudAppType } from "./cloud-app.js";

const migrationsUrl = new URL("../../../packages/db/migrations/", import.meta.url);
const NOW = new Date("2026-12-11T14:00:00.000Z");

interface RegisteredConnector {
  connector: { id: string };
  credential: { secret: string };
}

function event(overrides: Partial<CloudSourceEvent> = {}): CloudSourceEvent {
  return {
    schemaVersion: 1,
    providerId: "codex",
    surface: "cli",
    installationId: "installation-1",
    adapterVersion: "0.1.0",
    providerConversationId: "conversation-1",
    providerMessageId: "message-1",
    idempotencyKey: "event-1",
    contentHash: "e".repeat(64),
    role: "user",
    segments: [{ type: "text", text: "We decided to use PostgreSQL for canonical memory." }],
    occurredAt: "2026-12-11T13:59:00.000Z",
    capturedAt: "2026-12-11T13:59:01.000Z",
    ...overrides
  };
}

describe("NEURON cloud context and dossiers", () => {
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
    let idCounter = 0;
    let secretCounter = 0;
    app = createCloudApp({
      auth,
      db,
      idFactory: (kind) => `${kind}-${++idCounter}`,
      secretFactory: () => `nrn_conn_context-secret-${++secretCounter}`,
      clock: () => NOW
    });
  });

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

  async function register(cookie: string, scopes = ["capture:write", "context:read"]) {
    const response = await app.request("/v1/connectors", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({
        providerId: "codex",
        surface: "cli",
        installationId: "installation-1",
        adapterVersion: "0.1.0",
        scopes
      })
    });
    expect(response.status).toBe(201);
    return (await response.json()) as RegisteredConnector;
  }

  async function accountId(cookie: string): Promise<string> {
    const response = await app.request("/v1/account", { headers: { cookie } });
    return ((await response.json()) as { accountId: string }).accountId;
  }

  async function ingest(secret: string, value = event()) {
    const response = await app.request("/v1/ingest", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      body: JSON.stringify(value)
    });
    expect(response.status).toBe(201);
    return (await response.json()) as { sourceMessageId: string };
  }

  async function insertMemory(options: {
    accountId: string;
    id: string;
    projectId: string;
    sourceMessageId: string;
    title?: string;
    content?: string;
    kind?: MemoryKind;
    sensitivity?: Sensitivity;
    epistemicStatus?: "explicit" | "inferred" | "confirmed";
  }) {
    const createdAt = NOW;
    await db.insert(memories).values({
      id: options.id,
      accountId: options.accountId,
      projectId: options.projectId,
      kind: options.kind ?? "decision",
      currentVersion: 1,
      createdAt,
      updatedAt: createdAt
    });
    await db.insert(memoryRevisions).values({
      accountId: options.accountId,
      memoryId: options.id,
      version: 1,
      title: options.title ?? "PostgreSQL canonical memory",
      content: options.content ?? "NEURON uses PostgreSQL for canonical cloud memory.",
      tags: ["postgresql", "architecture"],
      epistemicStatus: options.epistemicStatus ?? "explicit",
      confidence: 0.95,
      sensitivity: options.sensitivity ?? "personal",
      lifecycle: "active",
      createdAt
    });
    await db.insert(memoryEvidence).values({
      id: `${options.id}-evidence`,
      accountId: options.accountId,
      memoryId: options.id,
      memoryVersion: 1,
      sourceMessageId: options.sourceMessageId,
      createdAt
    });
  }

  function context(secret: string, body: Record<string, unknown>) {
    return app.request("/v1/context", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      body: JSON.stringify({
        query: "PostgreSQL architecture",
        projectId: "project-1",
        maxTokens: 300,
        maxItems: 5,
        ...body
      })
    });
  }

  it("returns relevant cloud memory and recent sources with a delivery audit", async () => {
    const cookie = await signUp();
    const registered = await register(cookie);
    const ownerAccount = await accountId(cookie);
    await db.insert(projects).values({ id: "project-1", accountId: ownerAccount, name: "NEURON" });
    const source = await ingest(
      registered.credential.secret,
      event({ projectHint: { projectId: "project-1" } })
    );
    await insertMemory({
      accountId: ownerAccount,
      id: "memory-1",
      projectId: "project-1",
      sourceMessageId: source.sourceMessageId
    });

    const response = await context(registered.credential.secret, {});
    expect(response.status).toBe(200);
    const result = (await response.json()) as {
      requestId: string;
      packet: { items: { id: string }[] };
      recentSources: { sourceMessageId: string }[];
      estimatedTokens: number;
    };
    expect(result.packet.items.map((item) => item.id)).toEqual(["memory-1"]);
    expect(result.recentSources.map((item) => item.sourceMessageId)).toEqual([
      source.sourceMessageId
    ]);
    expect(result.estimatedTokens).toBeLessThanOrEqual(300);

    const audits = await db.select().from(contextDeliveries);
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      id: result.requestId,
      accountId: ownerAccount,
      memoryIds: ["memory-1"],
      recentSourceIds: [source.sourceMessageId]
    });
  });

  it("filters sensitivity, inference, and other projects", async () => {
    const cookie = await signUp();
    const registered = await register(cookie);
    const ownerAccount = await accountId(cookie);
    await db.insert(projects).values([
      { id: "project-1", accountId: ownerAccount, name: "NEURON" },
      { id: "project-2", accountId: ownerAccount, name: "Other" }
    ]);
    const source = await ingest(registered.credential.secret);
    await insertMemory({
      accountId: ownerAccount,
      id: "allowed-memory",
      projectId: "project-1",
      sourceMessageId: source.sourceMessageId
    });
    await insertMemory({
      accountId: ownerAccount,
      id: "restricted-memory",
      projectId: "project-1",
      sourceMessageId: source.sourceMessageId,
      sensitivity: "restricted"
    });
    await insertMemory({
      accountId: ownerAccount,
      id: "inferred-memory",
      projectId: "project-1",
      sourceMessageId: source.sourceMessageId,
      epistemicStatus: "inferred"
    });
    await insertMemory({
      accountId: ownerAccount,
      id: "other-project-memory",
      projectId: "project-2",
      sourceMessageId: source.sourceMessageId
    });

    const response = await context(registered.credential.secret, {
      includeInferred: false,
      allowedSensitivities: ["personal"],
      includeRecentSources: false
    });
    const result = (await response.json()) as { packet: { items: { id: string }[] } };
    expect(result.packet.items.map((item) => item.id)).toEqual(["allowed-memory"]);
  });

  it("excludes credential-shaped raw sources from fallback", async () => {
    const cookie = await signUp();
    const registered = await register(cookie);
    const ownerAccount = await accountId(cookie);
    await db.insert(projects).values({ id: "project-1", accountId: ownerAccount, name: "NEURON" });
    await ingest(
      registered.credential.secret,
      event({
        projectHint: { projectId: "project-1" },
        segments: [{ type: "text", text: "My password is synthetic-do-not-store" }]
      })
    );

    const response = await context(registered.credential.secret, {
      query: "unrelated project status",
      includeRecentSources: true
    });
    const result = (await response.json()) as { recentSources: unknown[] };
    expect(result.recentSources).toEqual([]);
  });

  it("keeps memory and recent sources inside the total token budget", async () => {
    const cookie = await signUp();
    const registered = await register(cookie);
    const ownerAccount = await accountId(cookie);
    await db.insert(projects).values({ id: "project-1", accountId: ownerAccount, name: "NEURON" });
    const source = await ingest(
      registered.credential.secret,
      event({
        projectHint: { projectId: "project-1" },
        segments: [{ type: "text", text: "architecture ".repeat(500) }]
      })
    );
    await insertMemory({
      accountId: ownerAccount,
      id: "large-memory",
      projectId: "project-1",
      sourceMessageId: source.sourceMessageId,
      content: "PostgreSQL architecture ".repeat(500)
    });

    const response = await context(registered.credential.secret, {
      maxTokens: 80,
      includeRecentSources: true
    });
    const result = (await response.json()) as {
      estimatedTokens: number;
      omittedSources: number;
    };
    expect(result.estimatedTokens).toBeLessThanOrEqual(80);
    expect(result.omittedSources).toBeGreaterThan(0);
  });

  it("builds a project dossier only from that project's usable memories", async () => {
    const cookie = await signUp();
    const registered = await register(cookie);
    const ownerAccount = await accountId(cookie);
    await db.insert(projects).values({ id: "project-1", accountId: ownerAccount, name: "NEURON" });
    const source = await ingest(registered.credential.secret);
    await insertMemory({
      accountId: ownerAccount,
      id: "decision-memory",
      projectId: "project-1",
      sourceMessageId: source.sourceMessageId
    });

    const response = await app.request("/v1/projects/project-1/dossier", {
      headers: { authorization: `Bearer ${registered.credential.secret}` }
    });
    expect(response.status).toBe(200);
    const result = (await response.json()) as {
      project: { name: string };
      dossier: { decisions: { id: string }[]; sourceMemoryCount: number };
    };
    expect(result.project.name).toBe("NEURON");
    expect(result.dossier.decisions.map((item) => item.id)).toEqual(["decision-memory"]);
    expect(result.dossier.sourceMemoryCount).toBe(1);
    expect(
      (
        await app.request("/v1/projects/missing/dossier", {
          headers: { authorization: `Bearer ${registered.credential.secret}` }
        })
      ).status
    ).toBe(404);
  });

  it("returns 404 for a nonexistent context project without writing an audit", async () => {
    const registered = await register(await signUp());
    const response = await context(registered.credential.secret, { projectId: "missing-project" });
    expect(response.status).toBe(404);
    expect(await db.select().from(contextDeliveries)).toHaveLength(0);
  });

  it("requires context:read for context and dossier routes", async () => {
    const registered = await register(await signUp(), ["capture:write"]);
    expect((await context(registered.credential.secret, {})).status).toBe(401);
    expect(
      (
        await app.request("/v1/projects/project-1/dossier", {
          headers: { authorization: `Bearer ${registered.credential.secret}` }
        })
      ).status
    ).toBe(401);
  });
});
