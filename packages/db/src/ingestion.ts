import {
  cloudIngestionCommandSchema,
  cloudIngestionReceiptSchema,
  type CloudIngestionCommand,
  type CloudIngestionReceipt
} from "@neuron/contracts";
import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { connectors, conversations, extractionJobs, sourceMessages } from "./schema.js";

export type CloudDatabase = NodePgDatabase;

export type CloudIngestionErrorCode =
  "CONNECTOR_NOT_FOUND" | "CONNECTOR_NOT_ACTIVE" | "IDEMPOTENCY_CONFLICT";

export class CloudIngestionError extends Error {
  constructor(readonly code: CloudIngestionErrorCode) {
    super(code);
    this.name = "CloudIngestionError";
  }
}

export interface CloudIngestionOptions {
  idFactory(kind: "conversation" | "source_message" | "extraction_job"): string;
  clock(): Date;
}

/**
 * Durable cloud ingestion with provider-scoped idempotency.
 *
 * The raw message and its extraction job commit in one transaction. Unique
 * constraints plus ON CONFLICT handle retries and concurrent delivery without
 * creating additional messages or jobs. Authentication is deliberately outside
 * this module: callers must derive account/connector ownership from verified
 * credentials, never from an untrusted request body.
 */
export class CloudIngestionService {
  constructor(
    private readonly db: CloudDatabase,
    private readonly options: CloudIngestionOptions
  ) {}

  async ingest(input: CloudIngestionCommand): Promise<CloudIngestionReceipt> {
    const command = cloudIngestionCommandSchema.parse(input);
    const { accountId, connectorId, event } = command;
    const now = this.options.clock();

    return this.db.transaction(async (tx) => {
      const connector = await tx
        .select({
          providerId: connectors.providerId,
          surface: connectors.surface,
          installationId: connectors.installationId,
          status: connectors.status
        })
        .from(connectors)
        .where(and(eq(connectors.accountId, accountId), eq(connectors.id, connectorId)))
        .limit(1);

      const currentConnector = connector[0];
      if (
        !currentConnector ||
        currentConnector.providerId !== event.providerId ||
        currentConnector.surface !== event.surface ||
        currentConnector.installationId !== event.installationId
      ) {
        throw new CloudIngestionError("CONNECTOR_NOT_FOUND");
      }
      if (currentConnector.status !== "active") {
        throw new CloudIngestionError("CONNECTOR_NOT_ACTIVE");
      }

      const duplicate = async () => {
        const rows = await tx
          .select()
          .from(sourceMessages)
          .where(
            and(
              eq(sourceMessages.accountId, accountId),
              eq(sourceMessages.connectorId, connectorId),
              eq(sourceMessages.idempotencyKey, event.idempotencyKey)
            )
          )
          .limit(1);
        return rows[0];
      };

      const duplicateReceipt = async (
        existing: typeof sourceMessages.$inferSelect
      ): Promise<CloudIngestionReceipt> => {
        if (existing.contentHash !== event.contentHash) {
          throw new CloudIngestionError("IDEMPOTENCY_CONFLICT");
        }
        const jobs = await tx
          .select({ id: extractionJobs.id })
          .from(extractionJobs)
          .where(
            and(
              eq(extractionJobs.accountId, accountId),
              eq(extractionJobs.sourceMessageId, existing.id),
              eq(extractionJobs.kind, "memory_extraction")
            )
          )
          .limit(1);
        return cloudIngestionReceiptSchema.parse({
          schemaVersion: 1,
          status: "duplicate",
          conversationId: existing.conversationId,
          sourceMessageId: existing.id,
          extractionJobId: jobs[0]?.id ?? null,
          acceptedAt: existing.createdAt.toISOString()
        });
      };

      const existing = await duplicate();
      if (existing) return duplicateReceipt(existing);

      const occurredAt = new Date(event.occurredAt);
      const capturedAt = new Date(event.capturedAt);
      const proposedConversationId = this.options.idFactory("conversation");

      await tx
        .insert(conversations)
        .values({
          id: proposedConversationId,
          accountId,
          connectorId,
          providerConversationId: event.providerConversationId,
          title: event.conversationTitle,
          projectHint: event.projectHint,
          lastMessageAt: occurredAt,
          createdAt: now,
          updatedAt: now
        })
        .onConflictDoNothing({
          target: [
            conversations.accountId,
            conversations.connectorId,
            conversations.providerConversationId
          ]
        });

      const conversationRows = await tx
        .select({ id: conversations.id })
        .from(conversations)
        .where(
          and(
            eq(conversations.accountId, accountId),
            eq(conversations.connectorId, connectorId),
            eq(conversations.providerConversationId, event.providerConversationId)
          )
        )
        .limit(1);
      const conversationId = conversationRows[0]?.id;
      if (!conversationId) throw new Error("Conversation persistence failed");

      const sourceMessageId = this.options.idFactory("source_message");
      const insertedMessages = await tx
        .insert(sourceMessages)
        .values({
          id: sourceMessageId,
          accountId,
          conversationId,
          connectorId,
          providerMessageId: event.providerMessageId,
          idempotencyKey: event.idempotencyKey,
          contentHash: event.contentHash,
          role: event.role,
          segments: event.segments,
          textContent: event.segments
            .map((segment) => (segment.type === "text" ? segment.text : ""))
            .join("\n"),
          occurredAt,
          capturedAt,
          sourceUri: event.sourceUri,
          adapterVersion: event.adapterVersion,
          createdAt: now
        })
        .onConflictDoNothing({
          target: [
            sourceMessages.accountId,
            sourceMessages.connectorId,
            sourceMessages.idempotencyKey
          ]
        })
        .returning({ id: sourceMessages.id });

      if (insertedMessages.length === 0) {
        const concurrentDuplicate = await duplicate();
        if (!concurrentDuplicate) throw new Error("Idempotent source-message lookup failed");
        return duplicateReceipt(concurrentDuplicate);
      }

      const extractionJobId = this.options.idFactory("extraction_job");
      await tx.insert(extractionJobs).values({
        id: extractionJobId,
        accountId,
        sourceMessageId,
        kind: "memory_extraction",
        status: "pending",
        availableAt: now,
        createdAt: now,
        updatedAt: now
      });

      await tx
        .update(conversations)
        .set({
          title: event.conversationTitle,
          projectHint: event.projectHint,
          lastMessageAt: sql`greatest(coalesce(${conversations.lastMessageAt}, ${occurredAt}), ${occurredAt})`,
          updatedAt: now
        })
        .where(and(eq(conversations.accountId, accountId), eq(conversations.id, conversationId)));

      await tx
        .update(connectors)
        .set({ lastSeenAt: now, updatedAt: now })
        .where(and(eq(connectors.accountId, accountId), eq(connectors.id, connectorId)));

      return cloudIngestionReceiptSchema.parse({
        schemaVersion: 1,
        status: "stored",
        conversationId,
        sourceMessageId,
        extractionJobId,
        acceptedAt: now.toISOString()
      });
    });
  }
}
