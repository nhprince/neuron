import type { CloudProjectHint } from "@neuron/contracts";
import {
  CloudMemoryStore,
  ExtractionJobService,
  type CloudDatabase,
  type ExtractionRunProfile
} from "@neuron/db";
import {
  MemoryEngine,
  MemoryEvidenceError,
  ModelBackedMemoryExtractor,
  type MemoryModelGateway
} from "@neuron/memory-core";

export interface CloudExtractionWorkerOptions {
  db: CloudDatabase;
  gateway: MemoryModelGateway;
  runProfile: ExtractionRunProfile;
  workerId: string;
  idFactory(kind: "memory" | "memory_evidence" | "extraction_run"): string;
  clock(): Date;
  leaseMs?: number;
}

export type ExtractionWorkerOutcome =
  | { status: "idle" }
  | {
      status: "completed";
      jobId: string;
      runId: string;
      sourceMessageId: string;
      accepted: number;
      proposed: number;
    }
  | {
      status: "retry_scheduled" | "failed" | "lock_lost";
      jobId: string;
      runId: string;
      sourceMessageId: string;
      errorCode: string;
    };

export class CloudExtractionWorker {
  private readonly jobs: ExtractionJobService;

  constructor(private readonly options: CloudExtractionWorkerOptions) {
    this.jobs = new ExtractionJobService(options.db, {
      idFactory: options.idFactory,
      clock: options.clock,
      ...(options.leaseMs === undefined ? {} : { leaseMs: options.leaseMs })
    });
  }

  async runNext(): Promise<ExtractionWorkerOutcome> {
    const claimed = await this.jobs.claimNext(this.options.workerId, this.options.runProfile);
    if (!claimed) return { status: "idle" };

    try {
      const projectHint: CloudProjectHint | null = claimed.projectHint;
      const store = new CloudMemoryStore(this.options.db, {
        accountId: claimed.accountId,
        jobId: claimed.jobId,
        runId: claimed.runId,
        workerId: claimed.workerId,
        evidenceIdFactory: () => this.options.idFactory("memory_evidence"),
        clock: this.options.clock
      });
      const extractor = new ModelBackedMemoryExtractor(this.options.gateway, {
        ...(projectHint ? { projectHint } : {})
      });
      const engine = new MemoryEngine(store, extractor, {
        idFactory: () => this.options.idFactory("memory"),
        clock: this.options.clock
      });
      const result = await engine.ingest([claimed.sourceEvent]);
      if (result.conflict) {
        return {
          status: "lock_lost",
          jobId: claimed.jobId,
          runId: claimed.runId,
          sourceMessageId: claimed.sourceEvent.id,
          errorCode: "EXTRACTION_LOCK_LOST"
        };
      }
      return {
        status: "completed",
        jobId: claimed.jobId,
        runId: claimed.runId,
        sourceMessageId: claimed.sourceEvent.id,
        accepted: result.accepted.length,
        proposed: result.proposed.length
      };
    } catch (error) {
      const errorCode = extractionErrorCode(error);
      const status = await this.jobs.recordFailure(claimed, errorCode);
      return {
        status,
        jobId: claimed.jobId,
        runId: claimed.runId,
        sourceMessageId: claimed.sourceEvent.id,
        errorCode
      };
    }
  }
}

function extractionErrorCode(error: unknown): string {
  if (error instanceof MemoryEvidenceError) return "INVALID_MODEL_EVIDENCE";
  if (error instanceof Error && error.name === "ZodError") return "INVALID_MODEL_OUTPUT";
  return "MODEL_EXTRACTION_FAILED";
}
