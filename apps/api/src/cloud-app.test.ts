import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { CloudSourceEvent } from "@neuron/contracts";
import { connectorCredentials, connectors, sourceMessages, type CloudDatabase } from "@neuron/db";
import { getMigrations } from "better-auth/db/migration";
import { drizzle } from "drizzle-orm/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBetterAuth, type BetterAuth } from "./auth.js";
import { createCloudApp, type CloudAppType } from "./cloud-app.js";

const migrationsUrl = new URL("../../../packages/db/migrations/", import.meta.url);
const event: CloudSourceEvent = {
  schemaVersion: 1,
  providerId: "codex",
  surface: "cli",
  installationId: "installation-1",
  adapterVersion: "0.1.0",
  providerConversationId: "conversation-1",
  providerMessageId: "message-1",
  conversationTitle: "Synthetic cloud test",
  idempotencyKey: "event-1",
  contentHash: "c".repeat(64),
  role: "user",
  segments: [{ type: "text", text: "The canonical memory store is PostgreSQL." }],
  occurredAt: "2026-12-11T12:00:00.000Z",
  capturedAt: "2026-12-11T12:00:01.000Z"
};

interface RegisteredConnector {
  connector: { id: string };
  credential: { id: string; secret: string; scopes: string[] };
}

describe("NEURON cloud API authentication and ingestion", () => {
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

    const kysely = new Kysely<unknown>({
      dialect: new PGliteDialect({ pglite: client })
    });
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
      secretFactory: () => `nrn_conn_test-secret-${++secretCounter}`,
      clock: () => new Date("2026-12-11T12:30:00.000Z")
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
    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    expect(cookie).toBeTruthy();
    return cookie as string;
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

  function ingest(secret: string, body: CloudSourceEvent = event) {
    return app.request("/v1/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${secret}`
      },
      body: JSON.stringify(body)
    });
  }

  it("rejects unauthenticated dashboard and connector requests", async () => {
    expect((await app.request("/v1/connectors")).status).toBe(401);
    expect((await ingest("nrn_conn_invalid")).status).toBe(401);
  });

  it("registers a connector without storing its plaintext credential", async () => {
    const cookie = await signUp();
    const registered = await register(cookie);

    expect(registered.credential.secret).toBe("nrn_conn_test-secret-1");
    const credentials = await db.select().from(connectorCredentials);
    expect(credentials).toHaveLength(1);
    expect(credentials[0]?.secretHash).toMatch(/^[a-f0-9]{64}$/);
    expect(credentials[0]?.secretHash).not.toBe(registered.credential.secret);

    const list = await app.request("/v1/connectors", { headers: { cookie } });
    const body = (await list.json()) as { connectors: { id: string }[] };
    expect(body.connectors.map((connector) => connector.id)).toEqual([registered.connector.id]);
    expect(JSON.stringify(body)).not.toContain(registered.credential.secret);
  });

  it("ingests and deduplicates source events with a scoped credential", async () => {
    const registered = await register(await signUp());

    const first = await ingest(registered.credential.secret);
    expect(first.status).toBe(201);
    const firstReceipt = (await first.json()) as Record<string, unknown>;
    const retry = await ingest(registered.credential.secret);
    expect(retry.status).toBe(200);
    expect((await retry.json()) as Record<string, unknown>).toEqual({
      ...firstReceipt,
      status: "duplicate"
    });
    expect(await db.select().from(sourceMessages)).toHaveLength(1);
  });

  it("rejects a credential without the required scope", async () => {
    const registered = await register(await signUp(), ["context:read"]);
    expect((await ingest(registered.credential.secret)).status).toBe(401);
    expect(await db.select().from(sourceMessages)).toHaveLength(0);
  });

  it("revokes a connector and its credentials", async () => {
    const cookie = await signUp();
    const registered = await register(cookie);
    const revoked = await app.request(`/v1/connectors/${registered.connector.id}`, {
      method: "DELETE",
      headers: { cookie }
    });
    expect(revoked.status).toBe(200);
    expect((await ingest(registered.credential.secret)).status).toBe(401);
    expect(await db.select().from(sourceMessages)).toHaveLength(0);
  });

  it("isolates connector management between accounts", async () => {
    const firstCookie = await signUp("first@example.test");
    const registered = await register(firstCookie);
    const secondCookie = await signUp("second@example.test");

    const secondList = await app.request("/v1/connectors", {
      headers: { cookie: secondCookie }
    });
    expect((await secondList.json()) as { connectors: unknown[] }).toEqual({
      schemaVersion: 1,
      connectors: []
    });
    const crossAccountRevoke = await app.request(`/v1/connectors/${registered.connector.id}`, {
      method: "DELETE",
      headers: { cookie: secondCookie }
    });
    expect(crossAccountRevoke.status).toBe(404);

    const connector = await db.select().from(connectors);
    expect(connector[0]?.status).toBe("active");
    expect((await ingest(registered.credential.secret)).status).toBe(201);
  });

  it("rejects malformed events before touching storage", async () => {
    const registered = await register(await signUp());
    const response = await ingest(registered.credential.secret, {
      ...event,
      contentHash: "not-a-hash"
    });
    expect(response.status).toBe(400);
    expect(await db.select().from(sourceMessages)).toHaveLength(0);
  });

  it("reports a live database in health checks", async () => {
    const response = await app.request("/health");
    expect(response.status).toBe(200);
    expect((await response.json()) as { ok: boolean }).toMatchObject({ ok: true });
  });
});
