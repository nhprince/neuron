import type {
  CloudProjectHint,
  CloudSourceEvent,
  ConnectorScope,
  EpistemicStatus,
  MemoryKind,
  MemoryLifecycle,
  Sensitivity,
  SourceSegment
} from "@neuron/contracts";
import {
  boolean,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";

/**
 * Application-owned account identity. Authentication-provider tables remain separate.
 * IDs are supplied by the application/auth boundary rather than database-generated.
 */
export const accounts = pgTable("accounts", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export type ConnectorCapability =
  "automatic" | "tool_based" | "session_based" | "manual" | "unknown" | "unsupported";

export const connectors = pgTable(
  "connectors",
  {
    id: text("id").notNull(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(),
    surface: text("surface").notNull(),
    installationId: text("installation_id").notNull(),
    adapterVersion: text("adapter_version").notNull(),
    captureCapability: text("capture_capability")
      .$type<ConnectorCapability>()
      .notNull()
      .default("unknown"),
    retrievalCapability: text("retrieval_capability")
      .$type<ConnectorCapability>()
      .notNull()
      .default("unknown"),
    status: text("status")
      .$type<"active" | "paused" | "needs_attention" | "revoked">()
      .notNull()
      .default("active"),
    capabilitiesVerifiedAt: timestamp("capabilities_verified_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    installation: uniqueIndex("connectors_installation_uidx").on(
      table.accountId,
      table.providerId,
      table.surface,
      table.installationId
    ),
    accountLookup: index("connectors_account_idx").on(table.accountId)
  })
);

/** Only credential hashes are stored. Plaintext connector secrets are returned once by the API. */
export const connectorCredentials = pgTable(
  "connector_credentials",
  {
    id: text("id").notNull(),
    accountId: text("account_id").notNull(),
    connectorId: text("connector_id").notNull(),
    secretHash: text("secret_hash").notNull(),
    scopes: jsonb("scopes").$type<ConnectorScope[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true })
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    connectorFk: foreignKey({
      name: "connector_credentials_connector_fk",
      columns: [table.accountId, table.connectorId],
      foreignColumns: [connectors.accountId, connectors.id]
    }).onDelete("cascade"),
    secretLookup: uniqueIndex("connector_credentials_secret_uidx").on(table.secretHash),
    connectorLookup: index("connector_credentials_connector_idx").on(
      table.accountId,
      table.connectorId
    )
  })
);

export const projects = pgTable(
  "projects",
  {
    id: text("id").notNull(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    repositoryUri: text("repository_uri"),
    workspacePath: text("workspace_path"),
    summary: text("summary"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    accountLookup: index("projects_account_idx").on(table.accountId),
    repositoryLookup: uniqueIndex("projects_repository_uidx").on(
      table.accountId,
      table.repositoryUri
    ),
    workspaceLookup: uniqueIndex("projects_workspace_uidx").on(table.accountId, table.workspacePath)
  })
);

export const conversations = pgTable(
  "conversations",
  {
    id: text("id").notNull(),
    accountId: text("account_id").notNull(),
    connectorId: text("connector_id").notNull(),
    providerConversationId: text("provider_conversation_id").notNull(),
    title: text("title"),
    projectHint: jsonb("project_hint").$type<CloudProjectHint>(),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    accountFk: foreignKey({
      name: "conversations_account_fk",
      columns: [table.accountId],
      foreignColumns: [accounts.id]
    }).onDelete("cascade"),
    connectorFk: foreignKey({
      name: "conversations_connector_fk",
      columns: [table.accountId, table.connectorId],
      foreignColumns: [connectors.accountId, connectors.id]
    }).onDelete("cascade"),
    providerConversation: uniqueIndex("conversations_provider_uidx").on(
      table.accountId,
      table.connectorId,
      table.providerConversationId
    ),
    recentLookup: index("conversations_recent_idx").on(table.accountId, table.lastMessageAt)
  })
);

/** Raw source text is canonical cloud data; derived memories never replace it. */
export const sourceMessages = pgTable(
  "source_messages",
  {
    id: text("id").notNull(),
    accountId: text("account_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    connectorId: text("connector_id").notNull(),
    providerMessageId: text("provider_message_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    contentHash: text("content_hash").notNull(),
    role: text("role").$type<CloudSourceEvent["role"]>().notNull(),
    segments: jsonb("segments").$type<SourceSegment[]>().notNull(),
    textContent: text("text_content").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    sourceUri: text("source_uri"),
    adapterVersion: text("adapter_version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    conversationFk: foreignKey({
      name: "source_messages_conversation_fk",
      columns: [table.accountId, table.conversationId],
      foreignColumns: [conversations.accountId, conversations.id]
    }).onDelete("cascade"),
    connectorFk: foreignKey({
      name: "source_messages_connector_fk",
      columns: [table.accountId, table.connectorId],
      foreignColumns: [connectors.accountId, connectors.id]
    }).onDelete("cascade"),
    idempotency: uniqueIndex("source_messages_idempotency_uidx").on(
      table.accountId,
      table.connectorId,
      table.idempotencyKey
    ),
    conversationOrder: index("source_messages_conversation_order_idx").on(
      table.accountId,
      table.conversationId,
      table.occurredAt
    ),
    contentHashLookup: index("source_messages_content_hash_idx").on(
      table.accountId,
      table.contentHash
    )
  })
);

/** Transactional extraction outbox. Errors use classes/codes, never raw content logs. */
export const extractionJobs = pgTable(
  "extraction_jobs",
  {
    id: text("id").notNull(),
    accountId: text("account_id").notNull(),
    sourceMessageId: text("source_message_id").notNull(),
    kind: text("kind").$type<"memory_extraction">().notNull().default("memory_extraction"),
    status: text("status")
      .$type<"pending" | "running" | "completed" | "failed">()
      .notNull()
      .default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: text("locked_by"),
    lastErrorCode: text("last_error_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true })
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    sourceMessageFk: foreignKey({
      name: "extraction_jobs_source_message_fk",
      columns: [table.accountId, table.sourceMessageId],
      foreignColumns: [sourceMessages.accountId, sourceMessages.id]
    }).onDelete("cascade"),
    messageKind: uniqueIndex("extraction_jobs_message_kind_uidx").on(
      table.accountId,
      table.sourceMessageId,
      table.kind
    ),
    workLookup: index("extraction_jobs_work_idx").on(table.status, table.availableAt)
  })
);

export const extractionRuns = pgTable(
  "extraction_runs",
  {
    id: text("id").notNull(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    schemaVersion: integer("schema_version").notNull(),
    status: text("status").$type<"running" | "completed" | "failed">().notNull(),
    sourceMessageCount: integer("source_message_count").notNull().default(0),
    candidateCount: integer("candidate_count").notNull().default(0),
    errorCode: text("error_code"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true })
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    accountLookup: index("extraction_runs_account_idx").on(table.accountId, table.startedAt)
  })
);

export const memories = pgTable(
  "memories",
  {
    id: text("id").notNull(),
    accountId: text("account_id").notNull(),
    projectId: text("project_id"),
    kind: text("kind").$type<MemoryKind>().notNull(),
    currentVersion: integer("current_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    accountFk: foreignKey({
      name: "memories_account_fk",
      columns: [table.accountId],
      foreignColumns: [accounts.id]
    }).onDelete("cascade"),
    projectFk: foreignKey({
      name: "memories_project_fk",
      columns: [table.accountId, table.projectId],
      foreignColumns: [projects.accountId, projects.id]
    }),
    projectLookup: index("memories_project_idx").on(table.accountId, table.projectId)
  })
);

export const memoryRevisions = pgTable(
  "memory_revisions",
  {
    memoryId: text("memory_id").notNull(),
    accountId: text("account_id").notNull(),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    epistemicStatus: text("epistemic_status").$type<EpistemicStatus>().notNull(),
    confidence: doublePrecision("confidence").notNull(),
    sensitivity: text("sensitivity").$type<Sensitivity>().notNull(),
    lifecycle: text("lifecycle").$type<MemoryLifecycle>().notNull(),
    validFrom: timestamp("valid_from", { withTimezone: true }),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    extractionRunId: text("extraction_run_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.memoryId, table.version] }),
    memoryFk: foreignKey({
      name: "memory_revisions_memory_fk",
      columns: [table.accountId, table.memoryId],
      foreignColumns: [memories.accountId, memories.id]
    }).onDelete("cascade"),
    extractionRunFk: foreignKey({
      name: "memory_revisions_extraction_run_fk",
      columns: [table.accountId, table.extractionRunId],
      foreignColumns: [extractionRuns.accountId, extractionRuns.id]
    }),
    currentLookup: index("memory_revisions_current_idx").on(
      table.accountId,
      table.memoryId,
      table.version
    )
  })
);

export const memoryEvidence = pgTable(
  "memory_evidence",
  {
    id: text("id").notNull(),
    accountId: text("account_id").notNull(),
    memoryId: text("memory_id").notNull(),
    memoryVersion: integer("memory_version").notNull(),
    sourceMessageId: text("source_message_id").notNull(),
    excerpt: text("excerpt"),
    startOffset: integer("start_offset"),
    endOffset: integer("end_offset"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    revisionFk: foreignKey({
      name: "memory_evidence_revision_fk",
      columns: [table.accountId, table.memoryId, table.memoryVersion],
      foreignColumns: [memoryRevisions.accountId, memoryRevisions.memoryId, memoryRevisions.version]
    }).onDelete("cascade"),
    sourceMessageFk: foreignKey({
      name: "memory_evidence_source_message_fk",
      columns: [table.accountId, table.sourceMessageId],
      foreignColumns: [sourceMessages.accountId, sourceMessages.id]
    }).onDelete("cascade"),
    sourceLookup: index("memory_evidence_source_idx").on(table.accountId, table.sourceMessageId)
  })
);

export const conversationProjects = pgTable(
  "conversation_projects",
  {
    accountId: text("account_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    projectId: text("project_id").notNull(),
    assignedBy: text("assigned_by").$type<"user" | "connector" | "model">().notNull(),
    confidence: doublePrecision("confidence"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.conversationId, table.projectId] }),
    conversationFk: foreignKey({
      name: "conversation_projects_conversation_fk",
      columns: [table.accountId, table.conversationId],
      foreignColumns: [conversations.accountId, conversations.id]
    }).onDelete("cascade"),
    projectFk: foreignKey({
      name: "conversation_projects_project_fk",
      columns: [table.accountId, table.projectId],
      foreignColumns: [projects.accountId, projects.id]
    }).onDelete("cascade"),
    projectLookup: index("conversation_projects_project_idx").on(table.accountId, table.projectId)
  })
);

/** Delivery metadata only; the full context packet is not duplicated into an audit log. */
export const contextDeliveries = pgTable(
  "context_deliveries",
  {
    id: text("id").notNull(),
    accountId: text("account_id").notNull(),
    connectorId: text("connector_id").notNull(),
    projectId: text("project_id"),
    query: text("query").notNull(),
    allowedSensitivities: jsonb("allowed_sensitivities").$type<Sensitivity[]>().notNull(),
    includeInferred: boolean("include_inferred").notNull(),
    includeRecentSources: boolean("include_recent_sources").notNull(),
    maxTokens: integer("max_tokens").notNull(),
    maxItems: integer("max_items").notNull(),
    memoryIds: jsonb("memory_ids").$type<string[]>().notNull(),
    recentSourceIds: jsonb("recent_source_ids").$type<string[]>().notNull(),
    estimatedTokens: integer("estimated_tokens").notNull(),
    omittedItems: integer("omitted_items").notNull(),
    omittedSources: integer("omitted_sources").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    connectorFk: foreignKey({
      name: "context_deliveries_connector_fk",
      columns: [table.accountId, table.connectorId],
      foreignColumns: [connectors.accountId, connectors.id]
    }).onDelete("cascade"),
    projectFk: foreignKey({
      name: "context_deliveries_project_fk",
      columns: [table.accountId, table.projectId],
      foreignColumns: [projects.accountId, projects.id]
    }),
    accountLookup: index("context_deliveries_account_idx").on(table.accountId, table.createdAt)
  })
);

export type AccountRow = typeof accounts.$inferSelect;
export type ConnectorRow = typeof connectors.$inferSelect;
export type ConnectorCredentialRow = typeof connectorCredentials.$inferSelect;
export type ConversationRow = typeof conversations.$inferSelect;
export type SourceMessageRow = typeof sourceMessages.$inferSelect;
export type ExtractionJobRow = typeof extractionJobs.$inferSelect;
export type MemoryRow = typeof memories.$inferSelect;
export type MemoryRevisionRow = typeof memoryRevisions.$inferSelect;
