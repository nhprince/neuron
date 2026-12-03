import type { MemoryItem } from "@neuron/contracts";

type TemporalMemoryFields = Pick<MemoryItem, "validFrom" | "validUntil" | "expiresAt">;

/**
 * Checks whether a memory is within its declared time window.
 *
 * validFrom is inclusive. validUntil and expiresAt are exclusive.
 * The caller supplies one clock value so a whole retrieval/dossier operation
 * evaluates every record against the same instant.
 */
export function isMemoryValidAt(item: TemporalMemoryFields, nowEpochMs: number): boolean {
  if (item.validFrom && Date.parse(item.validFrom) > nowEpochMs) return false;
  if (item.validUntil && Date.parse(item.validUntil) <= nowEpochMs) return false;
  if (item.expiresAt && Date.parse(item.expiresAt) <= nowEpochMs) return false;
  return true;
}
