import { describe, expect, it } from "vitest";
import type { MemoryItem } from "@neuron/contracts";
import { sourceEventStorageKey } from "@neuron/memory-core";
import {
  EncryptedMemoryRepository,
  VaultIntegrityError,
  type EncryptedIngestionCommit,
  type EncryptedMemoryEnvelope,
  type EncryptedVaultStore,
  type VaultCipher
} from "./encrypted-memory-repository";

function eventStorageKey(idempotencyKey: string): string {
  return sourceEventStorageKey({
    providerId: "provider-a",
    integrationId: "connector-a",
    idempotencyKey
  });
}

function memory(overrides: Partial<MemoryItem> = {}): MemoryItem {
  return {
    schemaVersion: 1,
    id: "memory-1",
    kind: "architecture",
    scope: { type: "project", projectId: "neuron" },
    title: "API architecture",
    content: "The API uses Hono and PostgreSQL.",
    tags: ["api", "typescript"],
    sourceRefs: ["source-1"],
    epistemicStatus: "explicit",
    confidence: 0.98,
    sensitivity: "personal",
    lifecycle: "active",
    createdAt: "2026-12-03T00:00:00.000Z",
    updatedAt: "2026-12-03T00:00:00.000Z",
    version: 1,
    ...overrides
  };
}

function token(value: string): string {
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode(value)) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Test-only reversible transform. It is intentionally NOT cryptography and
 * must never be used outside this test file.
 */
class TestVaultCipher implements VaultCipher {
  async memoryLookupToken(memoryId: string): Promise<string> {
    return `test-memory:${token(memoryId)}`;
  }

  async eventLookupToken(eventKey: string): Promise<string> {
    return `test-event:${token(eventKey)}`;
  }

  async encryptMemory(value: MemoryItem) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    return {
      envelopeVersion: 1,
      keyEpoch: 1,
      ciphertext: Uint8Array.from(bytes, (byte) => byte ^ 0xa5)
    };
  }

  async decryptMemory(envelope: EncryptedMemoryEnvelope): Promise<unknown> {
    const bytes = Uint8Array.from(envelope.ciphertext, (byte) => byte ^ 0xa5);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
}

function cloneEnvelope(envelope: EncryptedMemoryEnvelope): EncryptedMemoryEnvelope {
  return { ...envelope, ciphertext: Uint8Array.from(envelope.ciphertext) };
}

class TestEncryptedVaultStore implements EncryptedVaultStore {
  private readonly records = new Map<string, EncryptedMemoryEnvelope>();
  private readonly events = new Set<string>();

  async listMemoryEnvelopes(): Promise<EncryptedMemoryEnvelope[]> {
    return [...this.records.values()].map(cloneEnvelope);
  }

  async getMemoryEnvelope(lookupToken: string): Promise<EncryptedMemoryEnvelope | null> {
    const envelope = this.records.get(lookupToken);
    return envelope ? cloneEnvelope(envelope) : null;
  }

  async hasProcessedEventToken(eventToken: string): Promise<boolean> {
    return this.events.has(eventToken);
  }

  async commitIngestion(commit: EncryptedIngestionCommit): Promise<boolean> {
    if (commit.eventTokens.some((token) => this.events.has(token))) return false;
    if (commit.memories.some((memory) => this.records.has(memory.lookupToken))) return false;

    // Simulate one atomic transaction: check everything before writing anything.
    for (const memory of commit.memories)
      this.records.set(memory.lookupToken, cloneEnvelope(memory));
    for (const token of commit.eventTokens) this.events.add(token);
    return true;
  }

  async compareAndSwapMemory(
    lookupToken: string,
    expectedVersion: number,
    updated: EncryptedMemoryEnvelope
  ): Promise<boolean> {
    const current = this.records.get(lookupToken);
    if (!current || current.recordVersion !== expectedVersion) return false;
    this.records.set(lookupToken, cloneEnvelope(updated));
    return true;
  }

  rawEnvelopes(): EncryptedMemoryEnvelope[] {
    return [...this.records.values()].map(cloneEnvelope);
  }

  rawEventTokens(): string[] {
    return [...this.events];
  }

  addRawEnvelope(envelope: EncryptedMemoryEnvelope): void {
    this.records.set(envelope.lookupToken, cloneEnvelope(envelope));
  }
}

function createRepository() {
  const store = new TestEncryptedVaultStore();
  const cipher = new TestVaultCipher();
  return { store, cipher, repository: new EncryptedMemoryRepository(store, cipher) };
}

describe("EncryptedMemoryRepository", () => {
  it("persists ciphertext envelopes and returns validated plaintext only through the repository", async () => {
    const { store, repository } = createRepository();
    const record = memory();

    const committed = await repository.commitIngestion({
      eventKeys: [eventStorageKey("message-1")],
      memories: [record]
    });

    expect(committed).toBe(true);
    const raw = store.rawEnvelopes();
    expect(raw).toHaveLength(1);
    expect(new TextDecoder().decode(raw[0]!.ciphertext)).not.toContain(record.title);
    expect(await repository.listMemories()).toEqual([record]);
    expect(await repository.hasProcessedEvent(eventStorageKey("message-1"))).toBe(true);
    expect(store.rawEventTokens()).not.toContain(eventStorageKey("message-1"));
  });

  it("rejects duplicate ingestion atomically without writing additional memory records", async () => {
    const { store, repository } = createRepository();
    const commit = {
      eventKeys: [eventStorageKey("message-1")],
      memories: [memory()]
    };

    expect(await repository.commitIngestion(commit)).toBe(true);
    expect(await repository.commitIngestion(commit)).toBe(false);
    expect(store.rawEnvelopes()).toHaveLength(1);
    expect(store.rawEventTokens()).toHaveLength(1);
  });

  it("uses encrypted compare-and-swap updates and rejects stale writers", async () => {
    const { repository } = createRepository();
    await repository.commitIngestion({
      eventKeys: [eventStorageKey("event-1")],
      memories: [memory()]
    });

    const updated = memory({
      title: "Updated API architecture",
      version: 2,
      updatedAt: "2026-12-03T01:00:00.000Z"
    });

    expect(await repository.compareAndSwap(updated, 1)).toBe(true);
    expect(await repository.getMemory(updated.id)).toEqual(updated);
    expect(await repository.compareAndSwap(updated, 1)).toBe(false);
  });

  it("preserves tombstone records for future synchronization", async () => {
    const { repository, store } = createRepository();
    await repository.commitIngestion({
      eventKeys: [eventStorageKey("event-1")],
      memories: [memory()]
    });

    const tombstone = memory({
      lifecycle: "deleted",
      version: 2,
      updatedAt: "2026-12-03T01:00:00.000Z"
    });
    expect(await repository.compareAndSwap(tombstone, 1)).toBe(true);
    expect((await repository.listMemories())[0]?.lifecycle).toBe("deleted");
    expect(store.rawEnvelopes()).toHaveLength(1);
  });

  it("rejects an envelope whose lookup token does not match its decrypted memory ID", async () => {
    const { store, cipher, repository } = createRepository();
    const record = memory();
    const payload = await cipher.encryptMemory(record);
    store.addRawEnvelope({
      ...payload,
      lookupToken: await cipher.memoryLookupToken("different-id"),
      recordVersion: record.version
    });

    await expect(repository.listMemories()).rejects.toBeInstanceOf(VaultIntegrityError);
  });

  it("fails closed when decrypted data does not satisfy the memory schema", async () => {
    const { store, cipher, repository } = createRepository();
    const invalid = await cipher.encryptMemory(memory());
    const badPayload = await cipher.encryptMemory(memory());
    store.addRawEnvelope({
      ...badPayload,
      lookupToken: await cipher.memoryLookupToken("memory-1"),
      recordVersion: 1,
      ciphertext: new TextEncoder().encode("{not-json")
    });

    await expect(repository.listMemories()).rejects.toBeInstanceOf(VaultIntegrityError);
    expect(invalid.ciphertext.byteLength).toBeGreaterThan(0);
  });

  it("rejects memory updates that skip a version", async () => {
    const { repository } = createRepository();
    await expect(repository.compareAndSwap(memory({ version: 3 }), 1)).rejects.toBeInstanceOf(
      VaultIntegrityError
    );
  });
});
