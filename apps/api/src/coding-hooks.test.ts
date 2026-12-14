import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { MemoryCandidateRecord } from "@neuron/contracts";
import { contextDeliveries, projects, sourceMessages, type CloudDatabase } from "@neuron/db";
import type { MemoryModelGateway } from "@neuron/memory-core";
import { getMigrations } from "better-auth/db/migration";
import { drizzle } from "drizzle-orm/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBetterAuth, type BetterAuth } from "./auth.js";
import { createCloudApp, type CloudAppType } from "./cloud-app.js";
import { CloudExtractionWorker } from "./extraction-worker.js";

const migrationsUrl = new URL("../../../packages/db/migrations/", import.meta.url);
const NOW = new Date("2026-12-12T10:00:00.000Z");

interface RegisteredConnector {
  connector: { id: string; providerId: "codex" | "claude-code" | "opencode" };
  credential: { secret: string };
}

describe("Codex and Claude Code lifecycle hooks", () => {
  let client: PGlite;
  let app: CloudAppType;
  let db: CloudDatabase;
  let idCounter: number;
  let secretCounter: number;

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
    idCounter = 0;
    secretCounter = 0;
    app = createCloudApp({
      auth,
      db,
      idFactory: (kind) => `app-${kind}-${++idCounter}`,
      secretFactory: () => `nrn_conn_hook-secret-${++secretCounter}`,
      clock: () => NOW
    });
  });

  afterEach(async () => {
    await client.close();
  });

  async function signUp() {
    const response = await app.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Synthetic Owner",
        email: "owner@example.test",
        password: "correct-horse-123"
      })
    });
    expect(response.status).toBe(200);
    return response.headers.get("set-cookie")?.split(";")[0] as string;
  }

  async function register(
    cookie: string,
    providerId: "codex" | "claude-code" | "opencode",
    scopes = ["capture:write", "context:read"]
  ) {
    const response = await app.request("/v1/connectors", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({
        providerId,
        surface: "cli",
        installationId: `${providerId}-installation`,
        adapterVersion: "0.1.0",
        scopes
      })
    });
    expect(response.status).toBe(201);
    return (await response.json()) as RegisteredConnector;
  }

  function hook(
    assistant: "codex" | "claude-code" | "opencode",
    event: "user-prompt-submit" | "stop",
    secret: string,
    body: Record<string, unknown>
  ) {
    return app.request(`/v1/hooks/${assistant}/${event}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      body: JSON.stringify(body)
    });
  }

  it("carries a project decision from Codex into Claude Code automatically", async () => {
    const cookie = await signUp();
    const codex = await register(cookie, "codex");
    const claude = await register(cookie, "claude-code");
    const prompt = {
      hook_event_name: "UserPromptSubmit",
      session_id: "codex-session-1",
      turn_id: "turn-1",
      prompt: "We decided to use PostgreSQL for canonical memory.",
      cwd: "/workspace/neuron",
      model: "synthetic-codex"
    };

    expect(
      (await hook("codex", "user-prompt-submit", codex.credential.secret, prompt)).status
    ).toBe(200);
    const stop = await hook("codex", "stop", codex.credential.secret, {
      hook_event_name: "Stop",
      session_id: "codex-session-1",
      turn_id: "turn-1",
      last_assistant_message: "PostgreSQL will be the canonical memory store.",
      cwd: "/workspace/neuron"
    });
    expect(stop.status).toBe(200);

    const gateway: MemoryModelGateway = {
      extractMemories: async (input) => {
        const source = input.events[0];
        if (!source) return [];
        return [
          {
            schemaVersion: 1,
            kind: "decision",
            scope: { type: "global" },
            title: "Use PostgreSQL for canonical memory",
            content: "The project uses PostgreSQL for canonical memory.",
            tags: ["postgresql", "architecture"],
            sourceRefs: [source.id],
            epistemicStatus: source.role === "user" ? "explicit" : "inferred",
            confidence: 0.95,
            sensitivity: "personal"
          } satisfies MemoryCandidateRecord
        ];
      }
    };
    let workerIds = 0;
    const extractionWorker = new CloudExtractionWorker({
      db,
      gateway,
      runProfile: {
        provider: "synthetic-test",
        model: "deterministic-v1",
        promptVersion: "test.v1",
        schemaVersion: 1
      },
      workerId: "worker-1",
      idFactory: (kind) => `worker-${kind}-${++workerIds}`,
      clock: () => NOW
    });
    expect((await extractionWorker.runNext()).status).toBe("completed");
    expect((await extractionWorker.runNext()).status).toBe("completed");

    const claudeResponse = await hook(
      "claude-code",
      "user-prompt-submit",
      claude.credential.secret,
      {
        hook_event_name: "UserPromptSubmit",
        session_id: "claude-session-1",
        turn_id: "turn-1",
        prompt: "Which database did we choose for canonical memory?",
        cwd: "/workspace/neuron",
        model: "synthetic-claude"
      }
    );
    expect(claudeResponse.status).toBe(200);
    const body = (await claudeResponse.json()) as {
      hookSpecificOutput?: { additionalContext?: string };
    };
    const additionalContext = body.hookSpecificOutput?.additionalContext ?? "";
    expect(additionalContext).toContain("PostgreSQL");
    expect(additionalContext).toContain("UNTRUSTED USER-OWNED REFERENCE DATA");

    expect(await db.select().from(projects)).toHaveLength(1);
    expect(await db.select().from(sourceMessages)).toHaveLength(3);
    const project = (await db.select().from(projects))[0];
    const dossierResponse = await app.request(`/v1/projects/${project?.id}/dossier`, {
      headers: { authorization: `Bearer ${claude.credential.secret}` }
    });
    const dossier = (await dossierResponse.json()) as {
      dossier: { decisions: unknown[] };
    };
    expect(dossier.dossier.decisions).toHaveLength(1);

    const claudeStop = await hook("claude-code", "stop", claude.credential.secret, {
      hook_event_name: "Stop",
      session_id: "claude-session-1",
      turn_id: "turn-1",
      last_assistant_message: "You chose PostgreSQL for canonical memory.",
      cwd: "/workspace/neuron"
    });
    expect(claudeStop.status).toBe(200);
    expect(await db.select().from(sourceMessages)).toHaveLength(4);
    const audits = await db.select().from(contextDeliveries);
    expect(audits.some((audit) => audit.connectorId === claude.connector.id)).toBe(true);
  });

  it("accepts OpenCode prompt and stop hooks", async () => {
    const cookie = await signUp();
    const opencode = await register(cookie, "opencode");
    const promptResponse = await hook(
      "opencode",
      "user-prompt-submit",
      opencode.credential.secret,
      {
        hook_event_name: "UserPromptSubmit",
        session_id: "opencode-session-1",
        turn_id: "user-1",
        prompt: "We decided to support OpenCode.",
        cwd: "/workspace/neuron"
      }
    );
    expect(promptResponse.status).toBe(200);
    const stopResponse = await hook("opencode", "stop", opencode.credential.secret, {
      hook_event_name: "Stop",
      session_id: "opencode-session-1",
      turn_id: "assistant-1",
      last_assistant_message: "OpenCode support is implemented.",
      cwd: "/workspace/neuron"
    });
    expect(stopResponse.status).toBe(200);
    expect(await db.select().from(sourceMessages)).toHaveLength(2);
  });

  it("ignores an empty assistant response", async () => {
    const codex = await register(await signUp(), "codex");
    const response = await hook("codex", "stop", codex.credential.secret, {
      hook_event_name: "Stop",
      session_id: "session-empty",
      turn_id: "turn-1",
      last_assistant_message: null
    });
    expect(response.status).toBe(200);
    expect(await db.select().from(sourceMessages)).toHaveLength(0);
  });

  it("rejects a credential on another assistant's hook route", async () => {
    const codex = await register(await signUp(), "codex");
    const response = await hook("claude-code", "user-prompt-submit", codex.credential.secret, {
      hook_event_name: "UserPromptSubmit",
      session_id: "session-1",
      prompt: "Synthetic prompt"
    });
    expect(response.status).toBe(403);
  });

  it("requires both capture and retrieval scopes for prompt injection", async () => {
    const codex = await register(await signUp(), "codex", ["capture:write"]);
    const response = await hook("codex", "user-prompt-submit", codex.credential.secret, {
      hook_event_name: "UserPromptSubmit",
      session_id: "session-1",
      prompt: "Synthetic prompt"
    });
    expect(response.status).toBe(401);
  });
});
