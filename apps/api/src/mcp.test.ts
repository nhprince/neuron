import { createHash, randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { projects, sourceMessages, type CloudDatabase } from "@neuron/db";
import { getMigrations } from "better-auth/db/migration";
import { drizzle } from "drizzle-orm/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBetterAuth, type BetterAuth } from "./auth.js";
import { createCloudApp, type CloudAppType } from "./cloud-app.js";

const migrationsUrl = new URL("../../../packages/db/migrations/", import.meta.url);
const baseURL = "http://localhost:8787";
const resource = `${baseURL}/mcp`;

describe("hosted MCP and OAuth", () => {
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
      baseURL,
      mcpResource: resource
    });
    const { runMigrations } = await getMigrations(auth.options);
    await runMigrations();
    db = drizzle(client) as unknown as CloudDatabase;
    let idCounter = 0;
    app = createCloudApp({
      auth,
      db,
      mcpResource: resource,
      idFactory: (kind) => `${kind}-${++idCounter}`,
      secretFactory: () => "nrn_conn_mcp-secret",
      clock: () => new Date("2026-12-14T12:00:00.000Z")
    });
  }, 30_000);

  afterEach(async () => {
    await client.close();
  });

  function mcpRequest(body: unknown, token?: string) {
    const request = body as {
      method: string;
      params?: { name?: string; _meta?: Record<string, unknown> } & Record<string, unknown>;
    };
    const params = request.params ?? {};
    return app.request("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "MCP-Protocol-Version": "2026-07-28",
        "Mcp-Method": request.method,
        ...(request.method === "tools/call" && params.name ? { "Mcp-Name": params.name } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        ...request,
        params: {
          ...params,
          _meta: {
            ...params._meta,
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": {}
          }
        }
      })
    });
  }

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

  async function authorizeClient(
    cookie: string,
    scopes = "openid profile mcp:read mcp:write",
    onConsentLocation?: (location: string) => void
  ) {
    const registration = await app.request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "Synthetic MCP Client",
        redirect_uris: ["http://localhost:9999/callback"],
        application_type: "native",
        token_endpoint_auth_method: "none"
      })
    });
    expect([200, 201]).toContain(registration.status);
    const client = (await registration.json()) as { client_id: string };

    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authorizeUrl = new URL("/api/auth/oauth2/authorize", baseURL);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", client.client_id);
    authorizeUrl.searchParams.set("redirect_uri", "http://localhost:9999/callback");
    authorizeUrl.searchParams.set("scope", scopes);
    authorizeUrl.searchParams.set("resource", resource);
    authorizeUrl.searchParams.set("code_challenge", challenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
    const authorization = await app.request(authorizeUrl, { headers: { cookie } });
    let location = authorization.headers.get("location");
    if (location?.startsWith("/consent")) {
      onConsentLocation?.(location);
      const consent = await app.request("/api/auth/oauth2/consent", {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          accept: true,
          scope: scopes,
          oauth_query: location.slice(location.indexOf("?") + 1)
        })
      });
      expect(consent.status).toBe(200);
      location = consent.headers.get("location") ?? location;
      if (!consent.headers.get("location")) {
        const body = (await consent.json().catch(() => null)) as {
          code?: string;
          url?: string;
          redirect_uri?: string;
        } | null;
        location =
          body?.url ??
          body?.redirect_uri ??
          (body?.code ? `http://localhost:9999/callback?code=${body.code}` : location);
      }
    }
    let code = location ? new URL(location, baseURL).searchParams.get("code") : null;
    if (!code) {
      throw new Error(
        `Authorization failed (${authorization.status}) at ${location ?? authorizeUrl}`
      );
    }

    const tokenResponse = await app.request("/api/auth/oauth2/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client.client_id,
        redirect_uri: "http://localhost:9999/callback",
        code,
        code_verifier: verifier,
        resource
      }).toString()
    });
    if (tokenResponse.status !== 200) {
      throw new Error(
        `Token exchange failed (${tokenResponse.status}): ${await tokenResponse.text()}`
      );
    }
    const token = (await tokenResponse.json()) as { access_token: string };
    return token.access_token;
  }

  it("returns an OAuth challenge for unauthenticated MCP calls", async () => {
    const response = await mcpRequest({
      jsonrpc: "2.0",
      id: 0,
      method: "server/discover",
      params: {
        protocolVersion: "2026-07-28",
        capabilities: {},
        clientInfo: { name: "synthetic", version: "1.0" }
      }
    });
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBeTruthy();
  });

  it("publishes protected-resource metadata and rejects non-POST MCP transport", async () => {
    const metadata = await app.request("/.well-known/oauth-protected-resource/mcp");
    expect(metadata.status).toBe(200);
    expect(await metadata.text()).toContain(resource);
    expect((await app.request("/mcp")).status).toBe(405);
  });

  it("returns verified consent details and rejects tampering", async () => {
    const cookie = await signUp();
    let consentPath = "";
    await authorizeClient(cookie, "openid profile mcp:read mcp:write", (location) => {
      consentPath = location;
    });
    expect(consentPath).toContain("/consent?");
    const consentQuery = consentPath.slice("/consent".length);

    const response = await app.request(`/v1/oauth/consent${consentQuery}`, {
      headers: { cookie }
    });
    if (response.status !== 200) {
      throw new Error(
        `Consent details failed (${response.status}) at /v1/oauth/consent${consentPath}: ${await response.text()}`
      );
    }
    const details = (await response.json()) as {
      client: { name: string };
      scope: string;
      redirectUri: string;
    };
    expect(details.client.name).toBe("Synthetic MCP Client");
    expect(details.scope).toContain("mcp:read");
    expect(details.redirectUri).toBe("http://localhost:9999/callback");

    const tampered = consentQuery.replace(/sig=[^&]+/, "sig=tampered");
    expect(
      (await app.request(`/v1/oauth/consent${tampered}`, { headers: { cookie } })).status
    ).toBe(400);
    expect((await app.request(`/v1/oauth/consent${consentQuery}`)).status).toBe(401);
  });

  it("serves OAuth-protected MCP tools after a PKCE authorization-code flow", async () => {
    const token = await authorizeClient(await signUp());
    const initialized = await mcpRequest(
      {
        jsonrpc: "2.0",
        id: 0,
        method: "server/discover",
        params: {
          protocolVersion: "2026-07-28",
          capabilities: {},
          clientInfo: { name: "synthetic", version: "1.0" }
        }
      },
      token
    );
    if (initialized.status !== 200) {
      throw new Error(
        `MCP initialization failed (${initialized.status}): ${await initialized.text()}`
      );
    }

    const tools = await mcpRequest(
      { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
      token
    );
    expect(tools.status).toBe(200);
    expect(await tools.text()).toContain("memory_get_context");

    const remembered = await mcpRequest(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "memory_remember",
          arguments: {
            eventId: "event-1",
            content: "We decided to use PostgreSQL for canonical memory.",
            cwd: "/workspace/neuron"
          }
        }
      },
      token
    );
    expect(remembered.status).toBe(200);
    expect(await remembered.text()).toContain("stored");
    expect(await db.select().from(sourceMessages)).toHaveLength(1);
    const project = (await db.select().from(projects))[0];
    expect(project).toBeDefined();

    const context = await mcpRequest(
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "memory_get_context",
          arguments: {
            query: "Which database did we choose?",
            projectId: project?.id,
            includeRecentSources: true
          }
        }
      },
      token
    );
    expect(context.status).toBe(200);
    expect(await context.text()).toContain("PostgreSQL");
  });

  it("rejects memory writes when the token lacks mcp:write", async () => {
    const token = await authorizeClient(await signUp(), "openid profile mcp:read");
    await mcpRequest(
      {
        jsonrpc: "2.0",
        id: 0,
        method: "server/discover",
        params: {
          protocolVersion: "2026-07-28",
          capabilities: {},
          clientInfo: { name: "synthetic", version: "1.0" }
        }
      },
      token
    );
    const response = await mcpRequest(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "memory_remember",
          arguments: { eventId: "event-1", content: "Synthetic memory" }
        }
      },
      token
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("access token is missing required scope: mcp:write");
    expect(await db.select().from(sourceMessages)).toHaveLength(0);
  });
});
