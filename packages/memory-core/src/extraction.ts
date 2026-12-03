import type { MemoryItem, SourceEvent } from "@neuron/contracts";

/**
 * A candidate is not yet a persisted fact. It must keep evidence references,
 * epistemic status, confidence, and sensitivity so policy can decide whether
 * it becomes active memory.
 */
export type MemoryCandidate = Omit<
  MemoryItem,
  "id" | "version" | "lifecycle" | "createdAt" | "updatedAt"
>;

export interface MemoryExtractionInput {
  events: SourceEvent[];
  existingMemories: MemoryItem[];
  now: string;
}

export interface MemoryExtractor {
  /**
   * Extract memory candidates from already-authorized source events.
   *
   * Implementations may use a local model or a separately authorized inference
   * provider. The core package never makes network calls or sends plaintext to
   * a hosted model by itself.
   */
  extract(input: MemoryExtractionInput): Promise<MemoryCandidate[]>;
}
