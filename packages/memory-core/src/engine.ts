import {
  memoryCandidateSchema,
  sourceEventSchema,
  type MemoryItem,
  type SourceEvent
} from "@neuron/contracts";
import type { MemoryCandidate, MemoryExtractor } from "./extraction.js";
import type { MemoryStore } from "./store.js";

export interface MemoryEngineOptions {
  idFactory?: () => string;
  clock?: () => Date;
  autoAcceptConfidence?: number;
}

export interface IngestionResult {
  accepted: MemoryItem[];
  proposed: MemoryItem[];
  duplicateEventCount: number;
  conflict: boolean;
}

export class MemoryEvidenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MemoryEvidenceError";
  }
}

function defaultIdFactory(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Returns the vault-wide idempotency key for a provider event.
 *
 * Provider-local idempotency keys are not necessarily globally unique. Bind
 * them to the provider and integration using a stable JSON tuple before they
 * reach any MemoryStore or encrypted lookup-token implementation.
 */
const MAX_SOURCE_EVENT_IDENTIFIER_BYTES = 4096;
const sourceEventKeyEncoder = new TextEncoder();

function validateSourceEventKeyPart(value: string, field: string): void {
  if (value.length === 0) {
    throw new TypeError(`Source event ${field} cannot be empty.`);
  }

  // TextEncoder replaces unpaired UTF-16 surrogates with U+FFFD. Reject them
  // first so different runtimes cannot silently derive different token input.
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (index + 1 >= value.length || next < 0xdc00 || next > 0xdfff) {
        throw new TypeError(`Source event ${field} contains invalid Unicode.`);
      }
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw new TypeError(`Source event ${field} contains invalid Unicode.`);
    }
  }

  if (sourceEventKeyEncoder.encode(value).byteLength > MAX_SOURCE_EVENT_IDENTIFIER_BYTES) {
    throw new RangeError(`Source event ${field} exceeds the V1 UTF-8 size limit.`);
  }
}

export function sourceEventStorageKey(
  event: Pick<SourceEvent, "providerId" | "integrationId" | "idempotencyKey">
): string {
  validateSourceEventKeyPart(event.providerId, "providerId");
  validateSourceEventKeyPart(event.integrationId, "integrationId");
  validateSourceEventKeyPart(event.idempotencyKey, "idempotencyKey");

  const key = JSON.stringify([
    "neuron-source-event-v1",
    event.providerId,
    event.integrationId,
    event.idempotencyKey
  ]);

  if (sourceEventKeyEncoder.encode(key).byteLength > MAX_SOURCE_EVENT_IDENTIFIER_BYTES) {
    throw new RangeError("The namespaced source event key exceeds the V1 UTF-8 size limit.");
  }

  return key;
}

function shouldAutoAccept(candidate: MemoryCandidate, threshold: number): boolean {
  if (candidate.sensitivity === "sensitive" || candidate.sensitivity === "restricted") {
    return false;
  }

  const grounded =
    candidate.epistemicStatus === "explicit" || candidate.epistemicStatus === "confirmed";

  return grounded && candidate.confidence >= threshold;
}

function materializeCandidate(
  candidateInput: MemoryCandidate,
  sourceEventIds: Set<string>,
  id: string,
  now: string,
  threshold: number
): MemoryItem {
  const candidate = memoryCandidateSchema.parse(candidateInput);
  const unsupportedRefs = candidate.sourceRefs.filter(
    (sourceRef) => !sourceEventIds.has(sourceRef)
  );

  if (unsupportedRefs.length > 0) {
    throw new MemoryEvidenceError(
      `Memory candidate "${candidate.title}" references source events outside the ingestion batch.`
    );
  }

  return {
    ...candidate,
    id,
    lifecycle: shouldAutoAccept(candidate, threshold) ? "active" : "candidate",
    createdAt: now,
    updatedAt: now,
    version: 1
  };
}

/**
 * Orchestrates extraction and policy, but delegates inference and persistence.
 *
 * No network calls, database imports, browser APIs, or cloud bindings are used
 * here. A trusted client supplies its extractor and storage implementation.
 */
export class MemoryEngine {
  private readonly idFactory: () => string;
  private readonly clock: () => Date;
  private readonly threshold: number;

  constructor(
    private readonly store: MemoryStore,
    private readonly extractor: MemoryExtractor,
    options: MemoryEngineOptions = {}
  ) {
    this.idFactory = options.idFactory ?? defaultIdFactory;
    this.clock = options.clock ?? (() => new Date());
    this.threshold = options.autoAcceptConfidence ?? 0.85;

    if (this.threshold < 0 || this.threshold > 1) {
      throw new RangeError("autoAcceptConfidence must be between 0 and 1.");
    }
  }

  async ingest(inputEvents: SourceEvent[]): Promise<IngestionResult> {
    const validatedEvents = inputEvents.map((event) => sourceEventSchema.parse(event));
    const seenKeys = new Set<string>();
    const uniqueEvents = validatedEvents.filter((event) => {
      const eventKey = sourceEventStorageKey(event);
      if (seenKeys.has(eventKey)) return false;
      seenKeys.add(eventKey);
      return true;
    });

    const freshEvents: SourceEvent[] = [];
    const freshEventKeys: string[] = [];
    for (const event of uniqueEvents) {
      const eventKey = sourceEventStorageKey(event);
      if (await this.store.hasProcessedEvent(eventKey)) continue;
      freshEvents.push(event);
      freshEventKeys.push(eventKey);
    }

    const duplicateEventCount = validatedEvents.length - freshEvents.length;
    if (freshEvents.length === 0) {
      return { accepted: [], proposed: [], duplicateEventCount, conflict: false };
    }

    const now = this.clock().toISOString();
    const existingMemories = await this.store.listMemories();
    const candidates = await this.extractor.extract({
      events: freshEvents,
      existingMemories,
      now
    });

    const sourceEventIds = new Set(freshEvents.map((event) => event.id));
    const records = candidates.map((candidate) =>
      materializeCandidate(candidate, sourceEventIds, this.idFactory(), now, this.threshold)
    );

    const committed = await this.store.commitIngestion({
      eventKeys: freshEventKeys,
      memories: records
    });

    if (!committed) {
      // A concurrent ingestion won the race. The caller may retry; this
      // invocation deliberately does not report uncommitted records as saved.
      return { accepted: [], proposed: [], duplicateEventCount, conflict: true };
    }

    return {
      accepted: records.filter((record) => record.lifecycle === "active"),
      proposed: records.filter((record) => record.lifecycle === "candidate"),
      duplicateEventCount,
      conflict: false
    };
  }
}
