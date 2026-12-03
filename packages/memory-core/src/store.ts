import type { MemoryItem } from "@neuron/contracts";

export interface IngestionCommit {
  /** Every source idempotency key that contributed to this atomic ingestion. */
  eventKeys: string[];
  /** Validated memory records to persist with the event markers. */
  memories: MemoryItem[];
}

export interface MemoryStore {
  listMemories(): Promise<MemoryItem[]>;
  hasProcessedEvent(eventKey: string): Promise<boolean>;

  /**
   * Atomically persist the memories and mark all source event keys processed.
   *
   * Return false when one or more event keys have already been committed. A
   * production adapter must implement this as a transaction/unique constraint
   * so concurrent ingestion cannot create duplicate records.
   */
  commitIngestion(commit: IngestionCommit): Promise<boolean>;
}
