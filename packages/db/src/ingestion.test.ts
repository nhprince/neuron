import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { CloudIngestionCommand, CloudSourceEvent } from "@neuron/contracts";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CloudDatabase } from "./ingestion.js";
import { CloudIngestionService } from "./ingestion.js";
import { accounts, connectors, conversations, extractionJobs, sourceMessages } from "./schema.js";

const migrationsUrl = new URL("../migrations/", import.meta.url);
const NOW = new Date("2026-12-11T12:00:00.000Z");

function event(overrides: Partial<CloudSourceEvent> = {}): CloudSourceEvent {
  return {
    schemaVersion: 1,
    providerId: "codex",
    surface: "cli",
    installationId: "installation-1",
    adapterVersion: "0.1.0",
    providerConversationId: "provider-conversation-1",
    providerMessageId: "provider-message-1",
    conversationTitle: "Synthetic architecture discussion",
    idempotencyKey: "turn-1-user",
    contentHash: "a".repeat(64),
    role: "user",
    segments: [{ type: "text", text: "We decided to use PostgreSQL for canonical memory." }],
    occurredAt: "2026-12-11T11:59:00.000Z",
    capturedAt: "2026-12-11T11:59:01.000Z",
    projectHint: { repositoryUri: "https://example.invalid/synthetic/project.git" },
    ...overrides
  };
}

function command(overrides: Partial<CloudSourceEvent> = {}): CloudIngestionCommand {
  return { accountId: "account-1", connectorId: "connector-1", event: event(overrides) };
}

function ids() {
  const counters = { conversation: 0, source_message: 0, extraction_job: 0 };
  return (kind: keyof typeof counters) => `${kind}-${++counters[kind]}`;
}

describe("CloudIngestionService", () => {
  let db: CloudDatabase;
  let close: () => Promise<void>;

  beforeEach(async () => {
    const client = new PGlite();
    const migrationFiles = (await readdir(migrationsUrl))
      .filter((file) => file.endsWith(".sql"))
      .sort();
    for (const file of migrationFiles) {
      await client.exec(await readFile(new URL(file, migrationsUrl), "utf8"));
    }
    // PGlite and node-postgres expose the same Drizzle PG operations used here.
    // The production adapter remains node-postgres; this tests real SQL/migrations.
    db = drizzle(client) as unknown as CloudDatabase;
    close = () => client.close();

    await db.insert(accounts).values({ id: "account-1" });
    await db.insert(connectors).values({
      id: "connector-1",
      accountId: "account-1",
      providerId: "codex",
      surface: "cli",
      installationId: "installation-1",
      adapterVersion: "0.1.0",
      captureCapability: "automatic",
      retrievalCapability: "automatic"
    });
  });

  afterEach(async () => {
    await close();
  });

  function service(idFactory = ids()) {
    return new CloudIngestionService(db, { idFactory, clock: () => NOW });
  }

  it("stores the raw message and extraction job atomically", async () => {
    const receipt = await service().ingest(command());

    expect(receipt.status).toBe("stored");
    expect(receipt.extractionJobId).not.toBeNull();

    const messages = await db.select().from(sourceMessages);
    const jobs = await db.select().from(extractionJobs);
    const storedConversations = await db.select().from(conversations);
    expect(messages).toHaveLength(1);
    expect(jobs).toHaveLength(1);
    expect(storedConversations).toHaveLength(1);
    expect(messages[0]?.textContent).toBe("We decided to use PostgreSQL for canonical memory.");
    expect(messages[0]?.segments).toEqual(event().segments);
    expect(jobs[0]?.status).toBe("pending");
    expect(jobs[0]?.sourceMessageId).toBe(receipt.sourceMessageId);
  });

  it("returns the original receipt for an idempotent retry", async () => {
    const ingest = service();
    const first = await ingest.ingest(command());
    const second = await ingest.ingest(command());

    expect(second.status).toBe("duplicate");
    expect(second.conversationId).toBe(first.conversationId);
    expect(second.sourceMessageId).toBe(first.sourceMessageId);
    expect(second.extractionJobId).toBe(first.extractionJobId);
    expect(second.acceptedAt).toBe(first.acceptedAt);
    expect(await db.select().from(sourceMessages)).toHaveLength(1);
    expect(await db.select().from(extractionJobs)).toHaveLength(1);
    expect(await db.select().from(conversations)).toHaveLength(1);
  });

  it("rejects idempotency-key reuse with different content", async () => {
    const ingest = service();
    await ingest.ingest(command());

    await expect(ingest.ingest(command({ contentHash: "b".repeat(64) }))).rejects.toMatchObject({
      code: "IDEMPOTENCY_CONFLICT"
    });
    expect(await db.select().from(sourceMessages)).toHaveLength(1);
    expect(await db.select().from(extractionJobs)).toHaveLength(1);
  });

  it("does not trust a connector with mismatched provider identity", async () => {
    await expect(service().ingest(command({ providerId: "claude-code" }))).rejects.toMatchObject({
      code: "CONNECTOR_NOT_FOUND"
    });
    expect(await db.select().from(sourceMessages)).toHaveLength(0);
  });

  it("does not ingest through a paused connector", async () => {
    await db
      .update(connectors)
      .set({ status: "paused" })
      .where(and(eq(connectors.accountId, "account-1"), eq(connectors.id, "connector-1")));

    await expect(service().ingest(command())).rejects.toMatchObject({
      code: "CONNECTOR_NOT_ACTIVE"
    });
    expect(await db.select().from(sourceMessages)).toHaveLength(0);
  });

  it("rolls back a newly created conversation if a later write fails", async () => {
    let conversationCounter = 0;
    const ingest = service((kind) =>
      kind === "source_message" ? "shared-message-id" : `${kind}-${++conversationCounter}`
    );
    await ingest.ingest(command());

    await expect(
      ingest.ingest(
        command({
          providerConversationId: "provider-conversation-2",
          providerMessageId: "provider-message-2",
          idempotencyKey: "turn-2-user"
        })
      )
    ).rejects.toThrow();

    expect(await db.select().from(sourceMessages)).toHaveLength(1);
    const remainingConversations = await db.select().from(conversations);
    expect(remainingConversations).toHaveLength(1);
    expect(remainingConversations[0]?.providerConversationId).toBe("provider-conversation-1");
  });

  it("scopes idempotency to the account and connector", async () => {
    await db.insert(accounts).values({ id: "account-2" });
    await db.insert(connectors).values({
      id: "connector-2",
      accountId: "account-2",
      providerId: "codex",
      surface: "cli",
      installationId: "installation-2",
      adapterVersion: "0.1.0"
    });

    const first = await service().ingest(command());
    const second = await service().ingest({
      accountId: "account-2",
      connectorId: "connector-2",
      event: event({ installationId: "installation-2" })
    });

    expect(second.status).toBe("stored");
    expect(first.status).toBe("stored");
    const messages = await db.select().from(sourceMessages);
    expect(messages).toHaveLength(2);
    expect(new Set(messages.map((message) => message.accountId))).toEqual(
      new Set(["account-1", "account-2"])
    );
  });
});
