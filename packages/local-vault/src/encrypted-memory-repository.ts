import { memoryItemSchema, type MemoryItem } from "@neuron/contracts";
import type { IngestionCommit, MemoryRepository, MemoryStore } from "@neuron/memory-core";

/**
 * Opaque encrypted payload returned by a reviewed vault cipher implementation.
 *
 * This package deliberately does not select an algorithm, nonce strategy, key
 * hierarchy, or recovery mechanism. Those belong to the security-reviewed
 * implementation injected through VaultCipher.
 */
export interface EncryptedMemoryPayload {
  envelopeVersion: number;
  keyEpoch: number;
  ciphertext: Uint8Array;
}

/**
 * Metadata the storage layer is allowed to see. The memory ID and event
 * idempotency key are represented by stable opaque lookup tokens derived by
 * the vault cipher; they must not be raw source identifiers.
 */
export interface EncryptedMemoryEnvelope extends EncryptedMemoryPayload {
  lookupToken: string;
  recordVersion: number;
}

export interface EncryptedIngestionCommit {
  /** Stable opaque tokens, never raw provider/conversation/message IDs. */
  eventTokens: string[];
  /** Ciphertext envelopes only; no MemoryItem plaintext crosses this port. */
  memories: EncryptedMemoryEnvelope[];
}

export interface EncryptedVaultStore {
  listMemoryEnvelopes(): Promise<EncryptedMemoryEnvelope[]>;
  getMemoryEnvelope(lookupToken: string): Promise<EncryptedMemoryEnvelope | null>;
  hasProcessedEventToken(eventToken: string): Promise<boolean>;

  /**
   * Must atomically write all encrypted records and their idempotency markers.
   * If a token was previously committed, return false and write nothing.
   */
  commitIngestion(commit: EncryptedIngestionCommit): Promise<boolean>;

  /**
   * Must atomically compare the stored version and replace the ciphertext.
   * A stale writer returns false without changing the stored envelope.
   */
  compareAndSwapMemory(
    lookupToken: string,
    expectedVersion: number,
    updated: EncryptedMemoryEnvelope
  ): Promise<boolean>;
}

/**
 * Cryptographic boundary implemented only after the local-vault security
 * design has been reviewed. Lookup tokens must be deterministic within one
 * vault/key epoch policy and must not reveal their input identifiers.
 */
export interface VaultCipher {
  memoryLookupToken(memoryId: string): Promise<string>;
  eventLookupToken(eventKey: string): Promise<string>;
  encryptMemory(memory: MemoryItem): Promise<EncryptedMemoryPayload>;
  decryptMemory(envelope: EncryptedMemoryEnvelope): Promise<unknown>;
}

export class VaultIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VaultIntegrityError";
  }
}

function validateEnvelope(envelope: EncryptedMemoryEnvelope): void {
  if (
    !envelope.lookupToken ||
    !Number.isSafeInteger(envelope.recordVersion) ||
    envelope.recordVersion < 1
  ) {
    throw new VaultIntegrityError("Encrypted memory envelope metadata is invalid.");
  }
  if (!Number.isSafeInteger(envelope.envelopeVersion) || envelope.envelopeVersion < 1) {
    throw new VaultIntegrityError("Encrypted memory envelope version is unsupported.");
  }
  if (!Number.isSafeInteger(envelope.keyEpoch) || envelope.keyEpoch < 1) {
    throw new VaultIntegrityError("Encrypted memory key epoch is invalid.");
  }
  if (!(envelope.ciphertext instanceof Uint8Array) || envelope.ciphertext.byteLength === 0) {
    throw new VaultIntegrityError("Encrypted memory payload is empty or malformed.");
  }
}

function clonePayload(payload: EncryptedMemoryPayload): EncryptedMemoryPayload {
  return {
    envelopeVersion: payload.envelopeVersion,
    keyEpoch: payload.keyEpoch,
    ciphertext: Uint8Array.from(payload.ciphertext)
  };
}

function cloneEnvelope(envelope: EncryptedMemoryEnvelope): EncryptedMemoryEnvelope {
  return {
    ...clonePayload(envelope),
    lookupToken: envelope.lookupToken,
    recordVersion: envelope.recordVersion
  };
}

/**
 * Adapts the existing plaintext domain ports to an encrypted-at-rest storage
 * port. Plaintext exists only within the trusted caller/cipher boundary.
 *
 * This class is not itself encryption. A real VaultCipher and durable
 * EncryptedVaultStore are required before it can be used for user data.
 */
export class EncryptedMemoryRepository implements MemoryStore, MemoryRepository {
  constructor(
    private readonly store: EncryptedVaultStore,
    private readonly cipher: VaultCipher
  ) {}

  async listMemories(): Promise<MemoryItem[]> {
    const envelopes = await this.store.listMemoryEnvelopes();
    const seenTokens = new Set<string>();
    const memories: MemoryItem[] = [];

    for (const envelope of envelopes) {
      validateEnvelope(envelope);
      if (seenTokens.has(envelope.lookupToken)) {
        throw new VaultIntegrityError("The encrypted vault contains duplicate record tokens.");
      }
      seenTokens.add(envelope.lookupToken);
      memories.push(await this.decryptAndVerify(envelope));
    }

    return memories;
  }

  async getMemory(id: string): Promise<MemoryItem | null> {
    const lookupToken = await this.cipher.memoryLookupToken(id);
    const envelope = await this.store.getMemoryEnvelope(lookupToken);
    if (!envelope) return null;
    validateEnvelope(envelope);
    if (envelope.lookupToken !== lookupToken) {
      throw new VaultIntegrityError("Encrypted memory lookup token mismatch.");
    }
    return this.decryptAndVerify(envelope, id);
  }

  async hasProcessedEvent(eventKey: string): Promise<boolean> {
    const eventToken = await this.cipher.eventLookupToken(eventKey);
    if (!eventToken) throw new VaultIntegrityError("Event lookup token generation failed.");
    return this.store.hasProcessedEventToken(eventToken);
  }

  async commitIngestion(commit: IngestionCommit): Promise<boolean> {
    const eventTokens = await Promise.all(
      [...new Set(commit.eventKeys)].map((eventKey) => this.cipher.eventLookupToken(eventKey))
    );

    if (eventTokens.some((token) => !token) || new Set(eventTokens).size !== eventTokens.length) {
      throw new VaultIntegrityError("Source event lookup tokens are invalid or collide.");
    }

    const seenMemoryIds = new Set<string>();
    const encryptedMemories = await Promise.all(
      commit.memories.map(async (input) => {
        const memory = memoryItemSchema.parse(input);
        if (seenMemoryIds.has(memory.id)) {
          throw new VaultIntegrityError("An ingestion batch contains duplicate memory IDs.");
        }
        seenMemoryIds.add(memory.id);

        const lookupToken = await this.cipher.memoryLookupToken(memory.id);
        const payload = clonePayload(await this.cipher.encryptMemory(memory));
        const envelope: EncryptedMemoryEnvelope = {
          ...payload,
          lookupToken,
          recordVersion: memory.version
        };
        validateEnvelope(envelope);
        return envelope;
      })
    );

    const memoryTokens = encryptedMemories.map((memory) => memory.lookupToken);
    if (
      memoryTokens.some((token) => !token) ||
      new Set(memoryTokens).size !== memoryTokens.length
    ) {
      throw new VaultIntegrityError("Memory lookup tokens are invalid or collide.");
    }

    return this.store.commitIngestion({
      eventTokens,
      memories: encryptedMemories.map(cloneEnvelope)
    });
  }

  async compareAndSwap(updatedInput: MemoryItem, expectedVersion: number): Promise<boolean> {
    const updated = memoryItemSchema.parse(updatedInput);
    if (updated.version !== expectedVersion + 1) {
      throw new VaultIntegrityError(
        "Memory updates must increment the record version exactly once."
      );
    }

    const lookupToken = await this.cipher.memoryLookupToken(updated.id);
    const payload = clonePayload(await this.cipher.encryptMemory(updated));
    const envelope: EncryptedMemoryEnvelope = {
      ...payload,
      lookupToken,
      recordVersion: updated.version
    };
    validateEnvelope(envelope);

    return this.store.compareAndSwapMemory(lookupToken, expectedVersion, cloneEnvelope(envelope));
  }

  private async decryptAndVerify(
    envelope: EncryptedMemoryEnvelope,
    expectedMemoryId?: string
  ): Promise<MemoryItem> {
    let parsed: MemoryItem;

    try {
      parsed = memoryItemSchema.parse(await this.cipher.decryptMemory(cloneEnvelope(envelope)));
    } catch {
      throw new VaultIntegrityError("Encrypted memory could not be authenticated or validated.");
    }

    if (parsed.version !== envelope.recordVersion) {
      throw new VaultIntegrityError("Encrypted memory version does not match its envelope.");
    }
    if (expectedMemoryId && parsed.id !== expectedMemoryId) {
      throw new VaultIntegrityError("Encrypted memory ID does not match the requested record.");
    }

    const expectedToken = await this.cipher.memoryLookupToken(parsed.id);
    if (expectedToken !== envelope.lookupToken) {
      throw new VaultIntegrityError("Encrypted memory identity does not match its lookup token.");
    }

    return parsed;
  }
}
