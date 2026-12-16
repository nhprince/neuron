import { cloudBackupSchema, type CloudBackup } from "@neuron/contracts";
import { eq } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { CloudDatabase } from "./ingestion.js";
import {
  connectors,
  contextDeliveries,
  conversationProjects,
  conversations,
  extractionRuns,
  memories,
  memoryEvidence,
  memoryRevisions,
  projects,
  sourceMessages
} from "./schema.js";

type BackupRow = Record<string, unknown> & { accountId: string };

const TIMESTAMP_FIELDS = new Set([
  "createdAt",
  "updatedAt",
  "occurredAt",
  "capturedAt",
  "lastMessageAt",
  "availableAt",
  "lockedAt",
  "completedAt",
  "startedAt",
  "lastSeenAt",
  "lastUsedAt",
  "expiresAt",
  "revokedAt",
  "capabilitiesVerifiedAt",
  "validFrom",
  "validUntil",
  "expiresAt"
]);

export class CloudBackupError extends Error {
  constructor(readonly code: "ACCOUNT_MISMATCH" | "INVALID_BACKUP") {
    super(code);
    this.name = "CloudBackupError";
  }
}

function restoreRow(row: BackupRow): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      TIMESTAMP_FIELDS.has(key) && typeof value === "string" ? new Date(value) : value
    ])
  );
}

export class CloudBackupService {
  constructor(
    private readonly db: CloudDatabase,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async export(accountId: string): Promise<CloudBackup> {
    const data = {
      projects: await this.db.select().from(projects).where(eq(projects.accountId, accountId)),
      connectors: await this.db
        .select()
        .from(connectors)
        .where(eq(connectors.accountId, accountId)),
      conversations: await this.db
        .select()
        .from(conversations)
        .where(eq(conversations.accountId, accountId)),
      conversationProjects: await this.db
        .select()
        .from(conversationProjects)
        .where(eq(conversationProjects.accountId, accountId)),
      sourceMessages: await this.db
        .select()
        .from(sourceMessages)
        .where(eq(sourceMessages.accountId, accountId)),
      memories: await this.db.select().from(memories).where(eq(memories.accountId, accountId)),
      memoryRevisions: await this.db
        .select()
        .from(memoryRevisions)
        .where(eq(memoryRevisions.accountId, accountId)),
      memoryEvidence: await this.db
        .select()
        .from(memoryEvidence)
        .where(eq(memoryEvidence.accountId, accountId)),
      contextDeliveries: await this.db
        .select()
        .from(contextDeliveries)
        .where(eq(contextDeliveries.accountId, accountId)),
      extractionRuns: await this.db
        .select()
        .from(extractionRuns)
        .where(eq(extractionRuns.accountId, accountId))
    };
    return {
      schemaVersion: 1,
      kind: "neuron-cloud-backup",
      accountId,
      exportedAt: this.clock().toISOString(),
      data
    };
  }

  async restore(
    accountId: string,
    input: unknown
  ): Promise<{ inserted: number; tables: Record<string, number> }> {
    const parsed = cloudBackupSchema.safeParse(input);
    if (!parsed.success) throw new CloudBackupError("INVALID_BACKUP");
    const backup = parsed.data;
    if (backup.accountId !== accountId) throw new CloudBackupError("ACCOUNT_MISMATCH");

    for (const rows of Object.values(backup.data) as BackupRow[][]) {
      if (rows.some((row) => row.accountId !== accountId)) {
        throw new CloudBackupError("ACCOUNT_MISMATCH");
      }
    }

    return this.db.transaction(async (tx) => {
      const tables: Record<string, number> = {};
      const restoreTable = async (table: PgTable, rows: BackupRow[]) => {
        if (rows.length === 0) return 0;
        const values = rows.map(restoreRow);
        const inserted = await tx
          .insert(table)
          .values(values as never)
          .onConflictDoNothing()
          .returning();
        return inserted.length;
      };

      tables.projects = await restoreTable(projects, backup.data.projects);
      tables.connectors = await restoreTable(
        connectors,
        backup.data.connectors.map((connector) => ({
          ...connector,
          status: "paused",
          lastSeenAt: null,
          revokedAt: null
        }))
      );
      tables.conversations = await restoreTable(conversations, backup.data.conversations);
      tables.extractionRuns = await restoreTable(extractionRuns, backup.data.extractionRuns);
      tables.sourceMessages = await restoreTable(sourceMessages, backup.data.sourceMessages);
      tables.memories = await restoreTable(memories, backup.data.memories);
      tables.memoryRevisions = await restoreTable(memoryRevisions, backup.data.memoryRevisions);
      tables.memoryEvidence = await restoreTable(memoryEvidence, backup.data.memoryEvidence);
      tables.contextDeliveries = await restoreTable(
        contextDeliveries,
        backup.data.contextDeliveries
      );
      tables.conversationProjects = await restoreTable(
        conversationProjects,
        backup.data.conversationProjects
      );

      return {
        inserted: Object.values(tables).reduce((total, count) => total + count, 0),
        tables
      };
    });
  }
}
