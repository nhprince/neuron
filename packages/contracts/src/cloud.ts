import { z } from "zod";
import { contextRequestSchema, sourceSegmentSchema, type ContextPacket } from "./memory.js";

const cloudIdSchema = z.string().min(1).max(512);

/** Project/workspace evidence supplied by a connector rather than inferred from text. */
export const cloudProjectHintSchema = z.object({
  projectId: cloudIdSchema.optional(),
  repositoryUri: z.string().max(2048).optional(),
  workspacePath: z.string().max(4096).optional(),
  cwd: z.string().max(4096).optional()
});

/**
 * Provider-neutral source event accepted by the cloud ingestion boundary.
 * Account and connector ownership come from authenticated server-side context.
 */
export const cloudSourceEventSchema = z.object({
  schemaVersion: z.literal(1),
  providerId: cloudIdSchema,
  surface: cloudIdSchema,
  installationId: cloudIdSchema,
  adapterVersion: z.string().min(1).max(100),
  providerConversationId: cloudIdSchema,
  providerMessageId: cloudIdSchema.optional(),
  conversationTitle: z.string().min(1).max(500).optional(),
  idempotencyKey: z.string().min(1).max(512),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  role: z.enum(["user", "assistant", "tool", "system", "unknown"]),
  segments: z.array(sourceSegmentSchema).min(1),
  occurredAt: z.string().datetime({ offset: true }),
  capturedAt: z.string().datetime({ offset: true }),
  sourceUri: z.string().max(4096).optional(),
  projectHint: cloudProjectHintSchema.optional()
});

/** Internal command after authentication has established account/connector ownership. */
export const cloudIngestionCommandSchema = z.object({
  accountId: cloudIdSchema,
  connectorId: cloudIdSchema,
  event: cloudSourceEventSchema
});

export const cloudIngestionReceiptSchema = z.object({
  schemaVersion: z.literal(1),
  status: z.enum(["stored", "duplicate"]),
  conversationId: cloudIdSchema,
  sourceMessageId: cloudIdSchema,
  extractionJobId: cloudIdSchema.nullable(),
  acceptedAt: z.string().datetime({ offset: true })
});

export const connectorScopeSchema = z.enum(["capture:write", "context:read"]);

/** Dashboard-initiated connector registration. Capabilities are verified separately. */
export const connectorRegistrationSchema = z.object({
  providerId: cloudIdSchema,
  surface: cloudIdSchema,
  installationId: cloudIdSchema,
  adapterVersion: z.string().min(1).max(100),
  scopes: z.array(connectorScopeSchema).min(1).default(["capture:write"])
});

export const cloudContextRequestSchema = contextRequestSchema
  .omit({ requestId: true, integrationId: true, requestedAt: true })
  .extend({ includeRecentSources: z.boolean().default(true) });

export interface RecentSourceContext {
  sourceMessageId: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  occurredAt: string;
}

export interface CloudContextResult {
  schemaVersion: 1;
  requestId: string;
  packet: ContextPacket;
  recentSources: RecentSourceContext[];
  estimatedTokens: number;
  omittedSources: number;
}

export type CloudContextRequest = z.infer<typeof cloudContextRequestSchema>;
export type ConnectorScope = z.infer<typeof connectorScopeSchema>;
export type ConnectorRegistration = z.infer<typeof connectorRegistrationSchema>;
export type CloudProjectHint = z.infer<typeof cloudProjectHintSchema>;
export type CloudSourceEvent = z.infer<typeof cloudSourceEventSchema>;
export type CloudIngestionCommand = z.infer<typeof cloudIngestionCommandSchema>;
export type CloudIngestionReceipt = z.infer<typeof cloudIngestionReceiptSchema>;
