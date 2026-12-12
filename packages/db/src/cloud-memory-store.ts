import type { MemoryItem } from "@neuron/contracts";
import type { IngestionCommit, MemoryStore } from "@neuron/memory-core";
import { and, eq } from "drizzle-orm";
import type { CloudDatabase } from "./ingestion.js";
import { listCloudMemories } from "./memory-reader.js";
import {
  extractionJobs,
  extractionRuns,
  memories,
  memoryEvidence,
  memoryRevisions
} from "./schema.js";

export interface CloudMemoryStoreOptions {
  accountId: string;
  jobId: string;
  runId: string;
  workerId: string;
  evidenceIdFactory(): string;
  clock(): Date;
}

/** Current cloud memories plus atomic extraction/job completion for one claimed job. */
export class CloudMemoryStore implements MemoryStore {
  constructor(
    private readonly db: CloudDatabase,
    private readonly options: CloudMemoryStoreOptions
  ) {}

  async listMemories(): Promise<MemoryItem[]> {
    return listCloudMemories(this.db, this.options.accountId);
  }

  async hasProcessedEvent(_eventKey: string): Promise<boolean> {
    // Raw source idempotency happened during cloud ingestion. Exactly-once
    // extraction is owned by the claimed job and its atomic completion below.
    return false;
  }

  async commitIngestion(commit: IngestionCommit): Promise<boolean> {
    const { accountId, jobId, runId, workerId } = this.options;
    const now = this.options.clock();

    return this.db.transaction(async (tx) => {
      const completed = await tx
        .update(extractionJobs)
        .set({
          status: "completed",
          lockedAt: null,
          lockedBy: null,
          updatedAt: now,
          completedAt: now
        })
        .where(
          and(
            eq(extractionJobs.accountId, accountId),
            eq(extractionJobs.id, jobId),
            eq(extractionJobs.status, "running"),
            eq(extractionJobs.lockedBy, workerId)
          )
        )
        .returning({ id: extractionJobs.id });
      if (completed.length === 0) return false;

      const runs = await tx
        .update(extractionRuns)
        .set({
          status: "completed",
          candidateCount: commit.memories.length,
          completedAt: now
        })
        .where(and(eq(extractionRuns.accountId, accountId), eq(extractionRuns.id, runId)))
        .returning({ id: extractionRuns.id });
      if (runs.length === 0) throw new Error("Extraction run completion failed");

      for (const record of commit.memories) {
        await tx.insert(memories).values({
          id: record.id,
          accountId,
          projectId: record.scope.type === "project" ? record.scope.projectId : null,
          kind: record.kind,
          currentVersion: record.version,
          createdAt: new Date(record.createdAt),
          updatedAt: new Date(record.updatedAt)
        });
        await tx.insert(memoryRevisions).values({
          accountId,
          memoryId: record.id,
          version: record.version,
          title: record.title,
          content: record.content,
          tags: record.tags,
          epistemicStatus: record.epistemicStatus,
          confidence: record.confidence,
          sensitivity: record.sensitivity,
          lifecycle: record.lifecycle,
          validFrom: record.validFrom ? new Date(record.validFrom) : null,
          validUntil: record.validUntil ? new Date(record.validUntil) : null,
          expiresAt: record.expiresAt ? new Date(record.expiresAt) : null,
          extractionRunId: runId,
          createdAt: new Date(record.updatedAt)
        });
        for (const sourceMessageId of record.sourceRefs) {
          await tx.insert(memoryEvidence).values({
            id: this.options.evidenceIdFactory(),
            accountId,
            memoryId: record.id,
            memoryVersion: record.version,
            sourceMessageId,
            createdAt: now
          });
        }
      }

      return true;
    });
  }
}
