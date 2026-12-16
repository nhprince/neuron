import { createHash, randomBytes, randomUUID } from "node:crypto";
import { join } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  formatAdditionalContext,
  stopHookSchema,
  stopSourceEvent,
  userPromptHookSchema,
  userPromptSourceEvent,
  type CodingAssistant
} from "@neuron/connectors";
import {
  cloudContextRequestSchema,
  cloudSourceEventSchema,
  connectorRegistrationSchema,
  memoryKindSchema,
  memoryLifecycleSchema,
  type ConnectorScope
} from "@neuron/contracts";
import {
  CloudContextService,
  CloudDashboardService,
  CloudIngestionError,
  CloudBackupError,
  CloudBackupService,
  CloudIngestionService,
  CloudProjectNotFoundError,
  CloudProjectResolutionError,
  CloudProjectService,
  ConnectorService,
  type CloudDatabase
} from "@neuron/db";
import { sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import type { BetterAuth } from "./auth.js";
import { createNeuronMcpHandler } from "./mcp.js";
import { oauthConsentDetails } from "./oauth-consent.js";
import { InMemoryRateLimiter, rateLimit, type RateLimiter } from "./rate-limit.js";

interface CloudVariables {
  accountId: string;
  connectorId: string;
  credentialId: string;
  providerId: string;
  surface: string;
  installationId: string;
  adapterVersion: string;
}

type CloudContext = Context<{ Variables: CloudVariables }>;

export interface CloudAppDependencies {
  auth: BetterAuth;
  db: CloudDatabase;
  idFactory?(kind: string): string;
  secretFactory?(): string;
  clock?(): Date;
  mcpResource?: string;
  rateLimiter?: RateLimiter;
  trustProxy?: boolean;
  webDistDir?: string;
}

function hashSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

function jsonError(
  context: {
    json: (body: { error: { code: string; message: string } }, status?: number) => Response;
  },
  code: string,
  message: string,
  status: number
) {
  return context.json({ error: { code, message } }, status);
}

export function createCloudApp(dependencies: CloudAppDependencies) {
  const idFactory = dependencies.idFactory ?? ((kind: string) => `${kind}-${randomUUID()}`);
  const secretFactory =
    dependencies.secretFactory ?? (() => `nrn_conn_${randomBytes(32).toString("base64url")}`);
  const clock = dependencies.clock ?? (() => new Date());
  const connectorService = new ConnectorService(dependencies.db, { idFactory, clock });
  const ingestionService = new CloudIngestionService(dependencies.db, { idFactory, clock });
  const contextService = new CloudContextService(dependencies.db, { idFactory, clock });
  const projectService = new CloudProjectService(dependencies.db, { idFactory, clock });
  const dashboardService = new CloudDashboardService(dependencies.db);
  const backupService = new CloudBackupService(dependencies.db, clock);
  const rateLimiter = dependencies.rateLimiter ?? new InMemoryRateLimiter();
  const trustProxy = dependencies.trustProxy ?? false;
  const app = new Hono<{ Variables: CloudVariables }>();

  app.get("/", async (context) => {
    if (dependencies.webDistDir) {
      const response = await serveStatic({ path: join(dependencies.webDistDir, "index.html") })(
        context,
        async () => undefined
      );
      if (response) return response;
    }
    return context.json({
      name: "NEURON Cloud API",
      tagline: "One memory. Every intelligence.",
      status: "cloud-foundation"
    });
  });

  app.get("/health", async (context) => {
    try {
      await dependencies.db.execute(sql`select 1 as ok`);
      return context.json({
        ok: true,
        service: "neuron-cloud-api",
        version: "0.1.0",
        timestamp: clock().toISOString()
      });
    } catch {
      return context.json({ ok: false, service: "neuron-cloud-api" }, 503);
    }
  });

  app.get("/v1/capabilities", (context) =>
    context.json({
      apiVersion: "v1",
      phase: "cloud-foundation",
      capabilities: {
        authentication: true,
        connectorRegistration: true,
        rawCloudIngestion: true,
        memoryExtraction: false,
        memoryRetrieval: true,
        projectDossiers: true,
        contextDeliveryAudit: true,
        lifecycleHooks: true,
        hostedMcp: Boolean(dependencies.mcpResource),
        providerIntegrations: [
          "codex-hooks",
          "claude-code-hooks",
          "opencode-plugin",
          ...(dependencies.mcpResource ? ["hosted-mcp"] : [])
        ]
      },
      note: dependencies.mcpResource
        ? "Raw ingestion, retrieval, dossiers, lifecycle hooks, and hosted MCP are implemented. Live provider/model and real-client verification remain pending. The initial cloud processes plaintext and does not claim E2EE."
        : "Raw ingestion, retrieval, dossiers, and lifecycle hooks are implemented. Hosted MCP is not configured. The initial cloud processes plaintext and does not claim E2EE."
    })
  );

  app.use(
    "/api/auth/*",
    rateLimit({ bucket: "auth", limit: 20, windowMs: 5 * 60_000 }, rateLimiter, trustProxy)
  );
  app.use(
    "/v1/ingest",
    rateLimit({ bucket: "ingest", limit: 120, windowMs: 60_000 }, rateLimiter, trustProxy)
  );
  app.use(
    "/v1/hooks/*",
    rateLimit({ bucket: "hooks", limit: 240, windowMs: 60_000 }, rateLimiter, trustProxy)
  );
  app.use(
    "/v1/context",
    rateLimit({ bucket: "context", limit: 120, windowMs: 60_000 }, rateLimiter, trustProxy)
  );
  app.use(
    "/mcp",
    rateLimit({ bucket: "mcp", limit: 120, windowMs: 60_000 }, rateLimiter, trustProxy)
  );
  app.use(
    "/v1/*",
    rateLimit({ bucket: "api", limit: 300, windowMs: 60_000 }, rateLimiter, trustProxy)
  );

  app.on(["GET", "POST"], "/api/auth/*", (context) => dependencies.auth.handler(context.req.raw));
  app.on(["GET"], "/.well-known/*", (context) => dependencies.auth.handler(context.req.raw));

  const requireDashboardUser = async (
    context: {
      req: { raw: Request };
      set: (key: "accountId", value: string) => void;
    },
    next: () => Promise<void>
  ) => {
    const session = await dependencies.auth.api.getSession({
      headers: context.req.raw.headers
    });
    if (!session) {
      return jsonError(
        context as never,
        "AUTH_REQUIRED",
        "Sign in to manage NEURON connectors.",
        401
      );
    }
    context.set("accountId", session.user.id);
    await next();
  };

  app.use("/v1/account", requireDashboardUser);
  app.use("/v1/connectors", requireDashboardUser);
  app.use("/v1/connectors/*", requireDashboardUser);
  app.use("/v1/oauth/*", requireDashboardUser);
  app.use("/v1/dashboard/*", requireDashboardUser);
  app.use("/v1/memories/*", requireDashboardUser);
  app.use("/v1/context-deliveries", requireDashboardUser);
  app.use("/v1/backup/*", requireDashboardUser);

  app.get("/v1/account", async (context) => {
    const accountId = context.get("accountId");
    await connectorService.ensureAccount(accountId);
    return context.json({ schemaVersion: 1, accountId });
  });

  app.get("/v1/dashboard/overview", async (context) =>
    context.json({
      schemaVersion: 1,
      ...(await dashboardService.overview(context.get("accountId")))
    })
  );

  app.get("/v1/dashboard/projects", async (context) =>
    context.json({
      schemaVersion: 1,
      projects: await dashboardService.listProjects(context.get("accountId"))
    })
  );

  app.get("/v1/dashboard/projects/:id/dossier", async (context) => {
    const result = await contextService.getProjectDossier(
      context.get("accountId"),
      context.req.param("id")
    );
    if (!result) return jsonError(context, "NOT_FOUND", "The project was not found.", 404);
    return context.json(result);
  });

  app.get("/v1/memories", async (context) => {
    const kindValue = context.req.query("kind");
    const lifecycleValue = context.req.query("lifecycle");
    if (kindValue && !memoryKindSchema.safeParse(kindValue).success) {
      return jsonError(context, "INVALID_REQUEST", "Unknown memory kind.", 400);
    }
    if (lifecycleValue && !memoryLifecycleSchema.safeParse(lifecycleValue).success) {
      return jsonError(context, "INVALID_REQUEST", "Unknown memory lifecycle.", 400);
    }
    const requestedLimit = Number.parseInt(context.req.query("limit") ?? "100", 10);
    const queryValue = context.req.query("query");
    const projectValue = context.req.query("projectId");
    return context.json({
      schemaVersion: 1,
      memories: await dashboardService.listMemories(context.get("accountId"), {
        ...(queryValue ? { query: queryValue } : {}),
        ...(kindValue ? { kind: memoryKindSchema.parse(kindValue) } : {}),
        ...(lifecycleValue ? { lifecycle: memoryLifecycleSchema.parse(lifecycleValue) } : {}),
        ...(projectValue ? { projectId: projectValue } : {}),
        limit: Number.isSafeInteger(requestedLimit) ? requestedLimit : 100
      })
    });
  });

  app.get("/v1/memories/:id/evidence", async (context) => {
    const evidence = await dashboardService.memoryEvidence(
      context.get("accountId"),
      context.req.param("id"),
      Number.parseInt(context.req.query("version") ?? "1", 10)
    );
    if (!evidence) return jsonError(context, "NOT_FOUND", "Memory evidence was not found.", 404);
    return context.json({ schemaVersion: 1, evidence });
  });

  app.get("/v1/context-deliveries", async (context) =>
    context.json({
      schemaVersion: 1,
      deliveries: await dashboardService.listContextDeliveries(context.get("accountId"))
    })
  );

  app.get("/v1/backup", async (context) => {
    const backup = await backupService.export(context.get("accountId"));
    context.header(
      "Content-Disposition",
      `attachment; filename="neuron-backup-${backup.exportedAt.slice(0, 10)}.json"`
    );
    return context.json(backup);
  });

  app.post("/v1/backup/restore", async (context) => {
    const body = await context.req.json().catch(() => null);
    if (!body) return jsonError(context, "INVALID_BACKUP", "A NEURON backup is required.", 400);
    const accountId = context.get("accountId");
    await connectorService.ensureAccount(accountId);
    try {
      const result = await backupService.restore(accountId, body);
      return context.json({ schemaVersion: 1, ...result });
    } catch (error) {
      if (error instanceof CloudBackupError) {
        const status = error.code === "ACCOUNT_MISMATCH" ? 403 : 400;
        return jsonError(context, error.code, "The backup could not be restored.", status);
      }
      throw error;
    }
  });

  app.get("/v1/oauth/consent", (context) =>
    oauthConsentDetails(dependencies.auth, context.req.raw)
  );

  app.post("/v1/connectors", async (context) => {
    const body = await context.req.json().catch(() => null);
    const parsed = connectorRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(context, "INVALID_REQUEST", "The connector registration is malformed.", 400);
    }

    const secret = secretFactory();
    const result = await connectorService.register(
      context.get("accountId"),
      parsed.data,
      hashSecret(secret)
    );
    return context.json(
      {
        schemaVersion: 1,
        connector: result.connector,
        credential: {
          ...result.credential,
          secret,
          note: "Store this credential securely. It is shown only once and stored only as a hash."
        }
      },
      201
    );
  });

  app.get("/v1/connectors", async (context) =>
    context.json({
      schemaVersion: 1,
      connectors: await connectorService.list(context.get("accountId"))
    })
  );

  app.delete("/v1/connectors/:id", async (context) => {
    const revoked = await connectorService.revoke(
      context.get("accountId"),
      context.req.param("id")
    );
    if (!revoked) {
      return jsonError(context, "NOT_FOUND", "The connector was not found.", 404);
    }
    return context.json({ schemaVersion: 1, revoked: true });
  });

  const requireConnectorScope = (scope: ConnectorScope | ConnectorScope[]) =>
    async function (
      context: {
        req: { header(name: string): string | undefined };
        set: {
          (key: "accountId", value: string): void;
          (key: "connectorId", value: string): void;
          (key: "credentialId", value: string): void;
          (key: "providerId", value: string): void;
          (key: "surface", value: string): void;
          (key: "installationId", value: string): void;
          (key: "adapterVersion", value: string): void;
        };
      },
      next: () => Promise<void>
    ) {
      const authorization = context.req.header("authorization");
      const secret = authorization?.startsWith("Bearer nrn_conn_")
        ? authorization.slice("Bearer ".length)
        : null;
      const authenticated = secret
        ? await connectorService.authenticate(hashSecret(secret), scope)
        : null;
      if (!authenticated) {
        return jsonError(
          context as never,
          "CONNECTOR_UNAUTHORIZED",
          "A valid connector credential with the required scope is needed.",
          401
        );
      }
      context.set("accountId", authenticated.accountId);
      context.set("connectorId", authenticated.connectorId);
      context.set("credentialId", authenticated.credentialId);
      context.set("providerId", authenticated.providerId);
      context.set("surface", authenticated.surface);
      context.set("installationId", authenticated.installationId);
      context.set("adapterVersion", authenticated.adapterVersion);
      await next();
    };

  app.use("/v1/ingest", requireConnectorScope("capture:write"));

  app.post("/v1/ingest", async (context) => {
    const body = await context.req.json().catch(() => null);
    const parsed = cloudSourceEventSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(context, "INVALID_REQUEST", "The source event is malformed.", 400);
    }

    try {
      const receipt = await ingestionService.ingest({
        accountId: context.get("accountId"),
        connectorId: context.get("connectorId"),
        event: parsed.data
      });
      return context.json(receipt, receipt.status === "stored" ? 201 : 200);
    } catch (error) {
      if (error instanceof CloudIngestionError) {
        const status = error.code === "IDEMPOTENCY_CONFLICT" ? 409 : 403;
        return jsonError(context, error.code, "The source event could not be accepted.", status);
      }
      throw error;
    }
  });

  app.use("/v1/context", requireConnectorScope("context:read"));
  app.use("/v1/projects/*", requireConnectorScope("context:read"));

  app.post("/v1/context", async (context) => {
    const body = await context.req.json().catch(() => null);
    const parsed = cloudContextRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(context, "INVALID_REQUEST", "The context request is malformed.", 400);
    }
    try {
      const result = await contextService.buildContext(
        context.get("accountId"),
        context.get("connectorId"),
        parsed.data
      );
      return context.json(result);
    } catch (error) {
      if (error instanceof CloudProjectNotFoundError) {
        return jsonError(context, "NOT_FOUND", "The project was not found.", 404);
      }
      throw error;
    }
  });

  app.get("/v1/projects/:id/dossier", async (context) => {
    const result = await contextService.getProjectDossier(
      context.get("accountId"),
      context.req.param("id")
    );
    if (!result) return jsonError(context, "NOT_FOUND", "The project was not found.", 404);
    return context.json(result);
  });

  const hookIdentity = (context: CloudContext) => ({
    providerId: context.get("providerId"),
    surface: context.get("surface"),
    installationId: context.get("installationId"),
    adapterVersion: context.get("adapterVersion")
  });

  const resolveProjectHint = async (context: CloudContext, cwd?: string) =>
    projectService.resolve(context.get("accountId"), cwd ? { cwd } : undefined);

  const handleUserPrompt = async (assistant: CodingAssistant, context: CloudContext) => {
    if (context.get("providerId") !== assistant) {
      return jsonError(
        context,
        "PROVIDER_MISMATCH",
        "The connector is for a different assistant.",
        403
      );
    }
    const body = await context.req.json().catch(() => null);
    const parsed = userPromptHookSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(context, "INVALID_REQUEST", "The prompt hook payload is malformed.", 400);
    }
    const hook = parsed.data;
    const now = clock().toISOString();
    try {
      const projectHint = await resolveProjectHint(context, hook.cwd);
      const sourceEvent = userPromptSourceEvent(hook, {
        assistant,
        identity: hookIdentity(context),
        contentHash: hashSecret(
          JSON.stringify([assistant, hook.session_id, hook.turn_id, "user", hook.prompt])
        ),
        now,
        ...(projectHint ? { projectHint } : {})
      });
      const receipt = await ingestionService.ingest({
        accountId: context.get("accountId"),
        connectorId: context.get("connectorId"),
        event: sourceEvent
      });
      const result = await contextService.buildContext(
        context.get("accountId"),
        context.get("connectorId"),
        {
          query: hook.prompt,
          ...(sourceEvent.projectHint?.projectId
            ? { projectId: sourceEvent.projectHint.projectId }
            : {}),
          allowedSensitivities: ["public", "personal"],
          includeInferred: false,
          maxTokens: 1800,
          maxItems: 12,
          includeRecentSources: true
        },
        { excludeSourceMessageIds: [receipt.sourceMessageId] }
      );
      const additionalContext = formatAdditionalContext(result);
      return additionalContext
        ? context.json({
            hookSpecificOutput: {
              hookEventName: "UserPromptSubmit",
              additionalContext
            }
          })
        : context.json({});
    } catch (error) {
      if (
        error instanceof CloudProjectResolutionError ||
        error instanceof CloudProjectNotFoundError
      ) {
        return jsonError(context, "NOT_FOUND", "The project was not found.", 404);
      }
      throw error;
    }
  };

  const handleStop = async (assistant: CodingAssistant, context: CloudContext) => {
    if (context.get("providerId") !== assistant) {
      return jsonError(
        context,
        "PROVIDER_MISMATCH",
        "The connector is for a different assistant.",
        403
      );
    }
    const body = await context.req.json().catch(() => null);
    const parsed = stopHookSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(context, "INVALID_REQUEST", "The stop hook payload is malformed.", 400);
    }
    const hook = parsed.data;
    const now = clock().toISOString();
    const projectHint = await resolveProjectHint(context, hook.cwd);
    const sourceEvent = stopSourceEvent(hook, {
      assistant,
      identity: hookIdentity(context),
      contentHash: hashSecret(
        JSON.stringify([
          assistant,
          hook.session_id,
          hook.turn_id,
          "assistant",
          hook.last_assistant_message
        ])
      ),
      now,
      ...(projectHint ? { projectHint } : {})
    });
    if (!sourceEvent) return context.json({});
    await ingestionService.ingest({
      accountId: context.get("accountId"),
      connectorId: context.get("connectorId"),
      event: sourceEvent
    });
    return context.json({});
  };

  for (const assistant of ["codex", "claude-code", "opencode"] as const) {
    app.use(
      `/v1/hooks/${assistant}/user-prompt-submit`,
      requireConnectorScope(["capture:write", "context:read"])
    );
    app.use(`/v1/hooks/${assistant}/stop`, requireConnectorScope("capture:write"));
    app.post(`/v1/hooks/${assistant}/user-prompt-submit`, (context) =>
      handleUserPrompt(assistant, context)
    );
    app.post(`/v1/hooks/${assistant}/stop`, (context) => handleStop(assistant, context));
  }

  if (dependencies.mcpResource) {
    const mcpHandler = createNeuronMcpHandler({
      auth: dependencies.auth,
      db: dependencies.db,
      resource: dependencies.mcpResource,
      idFactory,
      clock
    });
    app.post("/mcp", (context) => mcpHandler(context.req.raw));
    app.all("/mcp", (context) =>
      jsonError(context, "METHOD_NOT_ALLOWED", "MCP uses stateless HTTP POST.", 405)
    );
  }

  if (dependencies.webDistDir) {
    app.use("/assets/*", serveStatic({ root: dependencies.webDistDir }));
  }

  app.notFound(async (context) => {
    const path = context.req.path;
    const isApiRoute =
      path === "/health" || path === "/mcp" || path.startsWith("/v1/") || path.startsWith("/api/");
    if (dependencies.webDistDir && context.req.method === "GET" && !isApiRoute) {
      const response = await serveStatic({ path: join(dependencies.webDistDir, "index.html") })(
        context,
        async () => undefined
      );
      if (response) return response;
    }
    return jsonError(context, "NOT_FOUND", "The requested API route does not exist.", 404);
  });

  app.onError((error, context) => {
    // Never log request bodies, source content, credentials, or authorization headers.
    console.error("Unhandled cloud API error", { name: error.name });
    return jsonError(context, "INTERNAL_ERROR", "An unexpected error occurred.", 500);
  });

  return app;
}

export type CloudAppType = ReturnType<typeof createCloudApp>;
