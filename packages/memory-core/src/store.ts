import type { MemoryItem } from "@neuron/contracts";

export interface IngestionCommit {
  /** Namespaced sourceEventStorageKey values, never provider-local idempotency keys. */
  eventKeys: string[];
  /** Validated memory records to persist with the event markers. */
  memories: MemoryItem[];
}

export interface MemoryStore {
  listMemories(): Promise<MemoryItem[]>;
  hasProcessedEvent(eventKey: string): Promise<boolean>;

  /**
   * Atomically persist the memories and mark all namespaced source event keys processed.
   * Keys are produced by sourceEventStorageKey(providerId, integrationId, idempotencyKey).
   *
   * Return false when one or more event keys have already been committed. A
   * production adapter must implement this as a transaction/unique constraint
   * so concurrent ingestion cannot create duplicate records.
   */
  commitIngestion(commit: IngestionCommit): Promise<boolean>;
}
