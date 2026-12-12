import type { CloudProjectHint, SourceEvent } from "@neuron/contracts";
import { and, asc, eq, lt, lte, or } from "drizzle-orm";
import type { CloudDatabase } from "./ingestion.js";
import {
  connectors,
  conversations,
  extractionJobs,
  extractionRuns,
  sourceMessages
} from "./schema.js";

export interface ExtractionRunProfile {
  provider: string;
  model: string;
  promptVersion: string;
  schemaVersion: number;
}

export interface ClaimedExtractionJob {
  jobId: string;
  runId: string;
  accountId: string;
  workerId: string;
  attempts: number;
  maxAttempts: number;
  sourceEvent: SourceEvent;
  projectHint: CloudProjectHint | null;
}

export interface ExtractionJobServiceOptions {
  idFactory(kind: "extraction_run"): string;
  clock(): Date;
  leaseMs?: number;
}

export class ExtractionJobService {
  constructor(
    private readonly db: CloudDatabase,
    private readonly options: ExtractionJobServiceOptions
  ) {}

  async claimNext(
    workerId: string,
    profile: ExtractionRunProfile
  ): Promise<ClaimedExtractionJob | null> {
    const now = this.options.clock();
    const leaseMs = this.options.leaseMs ?? 5 * 60_000;
    const staleBefore = new Date(now.getTime() - leaseMs);

    return this.db.transaction(async (tx) => {
      const candidates = await tx
        .select({
          id: extractionJobs.id,
          accountId: extractionJobs.accountId,
          sourceMessageId: extractionJobs.sourceMessageId,
          attempts: extractionJobs.attempts,
          maxAttempts: extractionJobs.maxAttempts
        })
        .from(extractionJobs)
        .where(
          and(
            or(
              eq(extractionJobs.status, "pending"),
              and(eq(extractionJobs.status, "running"), lt(extractionJobs.lockedAt, staleBefore))
            ),
            lt(extractionJobs.attempts, extractionJobs.maxAttempts),
            lte(extractionJobs.availableAt, now)
          )
        )
        .orderBy(asc(extractionJobs.availableAt), asc(extractionJobs.createdAt))
        .limit(1)
        .for("update", { skipLocked: true });

      const candidate = candidates[0];
      if (!candidate) return null;
      const attempts = candidate.attempts + 1;
      await tx
        .update(extractionJobs)
        .set({
          status: "running",
          attempts,
          lockedAt: now,
          lockedBy: workerId,
          updatedAt: now
        })
        .where(
          and(
            eq(extractionJobs.accountId, candidate.accountId),
            eq(extractionJobs.id, candidate.id)
          )
        );

      const sources = await tx
        .select({
          message: sourceMessages,
          providerId: connectors.providerId,
          conversationId: conversations.id,
          projectHint: conversations.projectHint
        })
        .from(sourceMessages)
        .innerJoin(
          connectors,
          and(
            eq(sourceMessages.accountId, connectors.accountId),
            eq(sourceMessages.connectorId, connectors.id)
          )
        )
        .innerJoin(
          conversations,
          and(
            eq(sourceMessages.accountId, conversations.accountId),
            eq(sourceMessages.conversationId, conversations.id)
          )
        )
        .where(
          and(
            eq(sourceMessages.accountId, candidate.accountId),
            eq(sourceMessages.id, candidate.sourceMessageId)
          )
        )
        .limit(1);
      const source = sources[0];
      if (!source) throw new Error("Claimed extraction source is missing");

      const runId = this.options.idFactory("extraction_run");
      await tx.insert(extractionRuns).values({
        id: runId,
        accountId: candidate.accountId,
        provider: profile.provider,
        model: profile.model,
        promptVersion: profile.promptVersion,
        schemaVersion: profile.schemaVersion,
        status: "running",
        sourceMessageCount: 1,
        startedAt: now
      });

      const message = source.message;
      return {
        jobId: candidate.id,
        runId,
        accountId: candidate.accountId,
        workerId,
        attempts,
        maxAttempts: candidate.maxAttempts,
        projectHint: source.projectHint,
        sourceEvent: {
          schemaVersion: 1,
          id: message.id,
          idempotencyKey: message.idempotencyKey,
          providerId: source.providerId,
          integrationId: message.connectorId,
          conversationId: source.conversationId,
          messageId: message.providerMessageId ?? message.id,
          role: message.role,
          segments: message.segments,
          occurredAt: message.occurredAt.toISOString(),
          capturedAt: message.capturedAt.toISOString(),
          ...(message.sourceUri ? { sourceUri: message.sourceUri } : {})
        }
      };
    });
  }

  async recordFailure(
    claimed: Pick<
      ClaimedExtractionJob,
      "jobId" | "runId" | "accountId" | "workerId" | "attempts" | "maxAttempts"
    >,
    errorCode: string
  ): Promise<"retry_scheduled" | "failed" | "lock_lost"> {
    const now = this.options.clock();
    const terminal = claimed.attempts >= claimed.maxAttempts;
    const backoffSeconds = Math.min(300, 2 ** claimed.attempts);
    const availableAt = new Date(now.getTime() + backoffSeconds * 1000);

    return this.db.transaction(async (tx) => {
      const updated = await tx
        .update(extractionJobs)
        .set({
          status: terminal ? "failed" : "pending",
          availableAt,
          lockedAt: null,
          lockedBy: null,
          lastErrorCode: errorCode.slice(0, 128),
          updatedAt: now,
          completedAt: terminal ? now : null
        })
        .where(
          and(
            eq(extractionJobs.accountId, claimed.accountId),
            eq(extractionJobs.id, claimed.jobId),
            eq(extractionJobs.status, "running"),
            eq(extractionJobs.lockedBy, claimed.workerId)
          )
        )
        .returning({ id: extractionJobs.id });
      if (updated.length === 0) return "lock_lost";

      await tx
        .update(extractionRuns)
        .set({ status: "failed", errorCode: errorCode.slice(0, 128), completedAt: now })
        .where(
          and(eq(extractionRuns.accountId, claimed.accountId), eq(extractionRuns.id, claimed.runId))
        );
      return terminal ? "failed" : "retry_scheduled";
    });
  }
}
