import { createHash } from "node:crypto";
import { requireMcpAuth } from "@better-auth/mcp";
import { createInsufficientScopeError } from "better-auth/oauth2";
import { formatAdditionalContext } from "@neuron/connectors";
import {
  CloudContextService,
  CloudIngestionService,
  CloudProjectNotFoundError,
  CloudProjectService,
  ConnectorService,
  type CloudDatabase
} from "@neuron/db";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { BetterAuth } from "./auth.js";

export interface NeuronMcpOptions {
  auth: BetterAuth;
  db: CloudDatabase;
  resource: string;
  idFactory(kind: string): string;
  clock(): Date;
}

function jsonContent(value: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value) }],
    ...(isError ? { isError: true } : {})
  };
}

function hasScope(claims: { scope?: unknown }, required: string): boolean {
  return typeof claims.scope === "string" && claims.scope.split(/\s+/).includes(required);
}

export function createNeuronMcpHandler(options: NeuronMcpOptions) {
  const contextService = new CloudContextService(options.db, options);
  const ingestionService = new CloudIngestionService(options.db, options);
  const connectorService = new ConnectorService(options.db, options);
  const projectService = new CloudProjectService(options.db, options);

  return requireMcpAuth(
    options.auth,
    async (request, claims) => {
      const accountId = claims.sub;
      const oauthClientId = claims.client_id ?? claims.azp;
      if (!accountId || typeof oauthClientId !== "string") {
        return new Response(JSON.stringify({ error: "invalid_token" }), { status: 401 });
      }
      const connector = await connectorService.ensureMcpConnector(accountId, oauthClientId);
      if (!connector)
        return new Response(JSON.stringify({ error: "connector_revoked" }), { status: 403 });

      const server = new McpServer({ name: "neuron-memory", version: "0.1.0" });
      const scope = { scope: claims.scope };
      server.registerTool(
        "memory_search",
        {
          description: "Search relevant NEURON cloud memories with provenance.",
          inputSchema: {
            query: z.string().min(1),
            projectId: z.string().optional(),
            maxItems: z.number().int().min(1).max(20).default(10)
          }
        },
        async (input) => {
          try {
            const result = await contextService.buildContext(accountId, connector.id, {
              query: input.query,
              ...(input.projectId ? { projectId: input.projectId } : {}),
              allowedSensitivities: ["public", "personal"],
              includeInferred: false,
              maxTokens: 2000,
              maxItems: input.maxItems,
              includeRecentSources: false
            });
            return jsonContent(result);
          } catch (error) {
            if (error instanceof CloudProjectNotFoundError) {
              return jsonContent({ error: "Project not found" }, true);
            }
            throw error;
          }
        }
      );

      server.registerTool(
        "memory_get_context",
        {
          description: "Build a bounded, untrusted-reference context packet for the current task.",
          inputSchema: {
            query: z.string().min(1),
            projectId: z.string().optional(),
            maxTokens: z.number().int().min(100).max(8000).default(1800),
            includeRecentSources: z.boolean().default(true)
          }
        },
        async (input) => {
          try {
            const result = await contextService.buildContext(accountId, connector.id, {
              query: input.query,
              ...(input.projectId ? { projectId: input.projectId } : {}),
              allowedSensitivities: ["public", "personal"],
              includeInferred: false,
              maxTokens: input.maxTokens,
              maxItems: 12,
              includeRecentSources: input.includeRecentSources
            });
            const additionalContext = formatAdditionalContext(result);
            return {
              content: [
                {
                  type: "text" as const,
                  text: additionalContext || JSON.stringify(result)
                }
              ]
            };
          } catch (error) {
            if (error instanceof CloudProjectNotFoundError) {
              return jsonContent({ error: "Project not found" }, true);
            }
            throw error;
          }
        }
      );

      server.registerTool(
        "memory_remember",
        {
          description:
            "Explicitly capture a durable source event for asynchronous memory extraction.",
          inputSchema: {
            eventId: z.string().min(1).max(256),
            content: z.string().min(1),
            title: z.string().min(1).max(500).optional(),
            projectId: z.string().optional(),
            conversationId: z.string().optional(),
            cwd: z.string().optional(),
            repositoryUri: z.string().optional()
          }
        },
        async (input) => {
          if (!hasScope(scope, "mcp:write")) throw createInsufficientScopeError(["mcp:write"]);
          const projectHint = await projectService.resolve(accountId, {
            ...(input.projectId ? { projectId: input.projectId } : {}),
            ...(input.cwd ? { cwd: input.cwd } : {}),
            ...(input.repositoryUri ? { repositoryUri: input.repositoryUri } : {})
          });
          const now = options.clock().toISOString();
          const receipt = await ingestionService.ingest({
            accountId,
            connectorId: connector.id,
            event: {
              schemaVersion: 1,
              providerId: "mcp",
              surface: "remote",
              installationId: oauthClientId,
              adapterVersion: "mcp-2026-07-28",
              providerConversationId: input.conversationId ?? `mcp-${oauthClientId}`,
              providerMessageId: input.eventId,
              conversationTitle: input.title,
              idempotencyKey: `mcp:${oauthClientId}:${input.eventId}`,
              contentHash: createHash("sha256").update(input.content).digest("hex"),
              role: "user",
              segments: [{ type: "text", text: input.content }],
              occurredAt: now,
              capturedAt: now,
              ...(projectHint ? { projectHint } : {})
            }
          });
          return jsonContent(receipt);
        }
      );

      server.registerTool(
        "project_get_dossier",
        {
          description: "Read a detailed NEURON project dossier.",
          inputSchema: { projectId: z.string().min(1) }
        },
        async (input) => {
          const result = await contextService.getProjectDossier(accountId, input.projectId);
          return result ? jsonContent(result) : jsonContent({ error: "Project not found" }, true);
        }
      );

      return createMcpHandler(() => server, { legacy: "reject" }).fetch(request);
    },
    {
      resource: options.resource,
      requiredScopes: ["mcp:read"]
    }
  );
}
