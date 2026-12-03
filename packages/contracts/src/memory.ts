import { z } from "zod";

export const memoryKindSchema = z.enum([
  "profile_fact",
  "preference",
  "goal",
  "experience",
  "knowledge",
  "project_overview",
  "feature",
  "architecture",
  "technology",
  "decision",
  "constraint",
  "status",
  "milestone",
  "risk",
  "open_question",
  "next_step",
  "temporary_context"
]);

export const memoryScopeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("global") }),
  z.object({
    type: z.literal("project"),
    projectId: z.string().min(1)
  })
]);

export const epistemicStatusSchema = z.enum([
  "explicit",
  "inferred",
  "confirmed",
  "imported",
  "disputed",
  "retracted"
]);

export const sensitivitySchema = z.enum([
  "public",
  "personal",
  "sensitive",
  "restricted"
]);

export const memoryLifecycleSchema = z.enum([
  "candidate",
  "active",
  "stale",
  "archived",
  "superseded",
  "deleted"
]);

export const memoryItemSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  kind: memoryKindSchema,
  scope: memoryScopeSchema,
  title: z.string().min(1).max(240),
  content: z.string().min(1),
  tags: z.array(z.string().min(1)).default([]),
  sourceRefs: z.array(z.string().min(1)).min(1),
  epistemicStatus: epistemicStatusSchema,
  confidence: z.number().min(0).max(1),
  sensitivity: sensitivitySchema,
  lifecycle: memoryLifecycleSchema,
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
  validFrom: z.string().datetime({ offset: true }).optional(),
  validUntil: z.string().datetime({ offset: true }).optional(),
  expiresAt: z.string().datetime({ offset: true }).optional(),
  version: z.number().int().positive()
});

export const sourceSegmentSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string()
  }),
  z.object({
    type: z.literal("attachment"),
    attachmentId: z.string().min(1),
    mediaType: z.string().optional(),
    name: z.string().optional()
  })
]);

export const sourceEventSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  idempotencyKey: z.string().min(1),
  providerId: z.string().min(1),
  integrationId: z.string().min(1),
  conversationId: z.string().min(1),
  messageId: z.string().min(1),
  role: z.enum(["user", "assistant", "tool", "system", "unknown"]),
  segments: z.array(sourceSegmentSchema).min(1),
  occurredAt: z.string().datetime({ offset: true }),
  capturedAt: z.string().datetime({ offset: true }),
  sourceUri: z.string().optional()
});

export const contextRequestSchema = z.object({
  requestId: z.string().min(1),
  integrationId: z.string().min(1),
  query: z.string().min(1),
  projectId: z.string().optional(),
  allowedKinds: z.array(memoryKindSchema).optional(),
  allowedSensitivities: z.array(sensitivitySchema).default(["public", "personal"]),
  includeInferred: z.boolean().default(true),
  maxTokens: z.number().int().positive().max(32000).default(2000),
  maxItems: z.number().int().positive().max(100).default(20),
  requestedAt: z.string().datetime({ offset: true })
});

export const memoryCandidateSchema = memoryItemSchema.omit({
  id: true,
  lifecycle: true,
  createdAt: true,
  updatedAt: true,
  version: true
});

export type MemoryKind = z.infer<typeof memoryKindSchema>;
export type MemoryScope = z.infer<typeof memoryScopeSchema>;
export type EpistemicStatus = z.infer<typeof epistemicStatusSchema>;
export type Sensitivity = z.infer<typeof sensitivitySchema>;
export type MemoryLifecycle = z.infer<typeof memoryLifecycleSchema>;
export type MemoryItem = z.infer<typeof memoryItemSchema>;
export type MemoryCandidateRecord = z.infer<typeof memoryCandidateSchema>;
export type SourceSegment = z.infer<typeof sourceSegmentSchema>;
export type SourceEvent = z.infer<typeof sourceEventSchema>;
export type ContextRequest = z.infer<typeof contextRequestSchema>;

export interface ContextPacket {
  schemaVersion: 1;
  requestId: string;
  createdAt: string;
  items: MemoryItem[];
  estimatedTokens: number;
  omittedItems: number;
}
