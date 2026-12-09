import { memoryItemSchema, type MemoryItem } from "@neuron/contracts";
import { MemoryEngine, RuleBasedMemoryExtractor, type MemoryRepository } from "@neuron/memory-core";
import type { IngestionCommit, MemoryStore } from "@neuron/memory-core";
import { previewConversation } from "../dev/preview-conversation";

/**
 * Persistent local storage for memories in the browser.
 *
 * IMPORTANT AND DELIBERATE: this is *not* encrypted. It writes MemoryItem
 * plaintext to IndexedDB. It exists because the alternative is a preview that
 * resets on refresh, which is a demo rather than a product, and because the
 * production cipher is not implemented - Protocol V1 is still awaiting
 * independent review, and connecting an unreviewed cipher to real user memories
 * is exactly what the release gate forbids.
 *
 * The consequence is stated in the UI wherever these records are shown. It is
 * the honest position: memory is stored on this device, in this browser profile,
 * unencrypted, and clearing the profile clears the memory. When the reviewed
 * cipher lands, this repository is what gets replaced by the encrypted one,
 * behind the same MemoryRepository port - which is why it is written against
 * that port rather than bespoke to the pages.
 */

const DATABASE_NAME = "neuron-local-memory";
const DATABASE_VERSION = 1;
const MEMORY_STORE = "memory-records";
const EVENT_STORE = "processed-source-events";

/**
 * The persistence seam. Everything above this interface is pure domain logic
 * with no IndexedDB knowledge, which is what lets it be tested in Node.
 */
export interface MemoryRecordStore {
  getAll(): Promise<MemoryItem[]>;
  get(id: string): Promise<MemoryItem | null>;
  put(record: MemoryItem): Promise<void>;
  delete(id: string): Promise<void>;
  hasEventKey(eventKey: string): Promise<boolean>;
  putEventKey(eventKey: string): Promise<void>;
}

/** In-memory driver. Used by tests and as the fallback when IndexedDB is absent. */
export class InMemoryRecordStore implements MemoryRecordStore {
  private readonly records = new Map<string, MemoryItem>();
  private readonly eventKeys = new Set<string>();

  async getAll(): Promise<MemoryItem[]> {
    return [...this.records.values()];
  }

  async get(id: string): Promise<MemoryItem | null> {
    return this.records.get(id) ?? null;
  }

  async put(record: MemoryItem): Promise<void> {
    this.records.set(record.id, record);
  }

  async delete(id: string): Promise<void> {
    this.records.delete(id);
  }

  async hasEventKey(eventKey: string): Promise<boolean> {
    return this.eventKeys.has(eventKey);
  }

  async putEventKey(eventKey: string): Promise<void> {
    this.eventKeys.add(eventKey);
  }
}

/**
 * IndexedDB driver. Records are stored as plain structured-cloneable objects.
 *
 * Reads treat stored data as untrusted: IndexedDB is writable by any script on
 * the origin, so a record is validated before it is handed to the domain layer
 * and a malformed one fails the read rather than propagating.
 */
export class IndexedDbRecordStore implements MemoryRecordStore {
  private readonly database: Promise<IDBDatabase>;

  constructor(options: { databaseName?: string } = {}) {
    const factory = globalThis.indexedDB;
    if (!factory) throw new Error("IndexedDB is not available in this browser.");

    this.database = new Promise((resolve, reject) => {
      const request = factory.open(options.databaseName ?? DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(MEMORY_STORE)) {
          database.createObjectStore(MEMORY_STORE, { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains(EVENT_STORE)) {
          database.createObjectStore(EVENT_STORE, { keyPath: "key" });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
      request.onerror = () =>
        reject(request.error ?? new Error("The local memory database could not be opened."));
    });
  }

  private async store(name: string, mode: IDBTransactionMode): Promise<IDBObjectStore> {
    const database = await this.database;
    return database.transaction(name, mode).objectStore(name);
  }

  async getAll(): Promise<MemoryItem[]> {
    const store = await this.store(MEMORY_STORE, "readonly");
    const result = await request<MemoryItem[]>(store.getAll());
    if (!Array.isArray(result)) throw new Error("The local memory store returned invalid data.");
    return result.map(validateRecord);
  }

  async get(id: string): Promise<MemoryItem | null> {
    const store = await this.store(MEMORY_STORE, "readonly");
    const result = await request<MemoryItem | undefined>(store.get(id));
    return result === undefined ? null : validateRecord(result);
  }

  async put(record: MemoryItem): Promise<void> {
    const store = await this.store(MEMORY_STORE, "readwrite");
    await request(store.put(record));
  }

  async delete(id: string): Promise<void> {
    const store = await this.store(MEMORY_STORE, "readwrite");
    await request(store.delete(id));
  }

  async hasEventKey(eventKey: string): Promise<boolean> {
    const store = await this.store(EVENT_STORE, "readonly");
    const result = await request<{ key: string } | undefined>(store.get(eventKey));
    return result !== undefined && result.key === eventKey;
  }

  async putEventKey(eventKey: string): Promise<void> {
    const store = await this.store(EVENT_STORE, "readwrite");
    await request(store.put({ key: eventKey }));
  }
}

/** Promisify an IndexedDB request, mapping failure to a rejection. */
function request<T>(source: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    source.onsuccess = () => resolve(source.result);
    source.onerror = () => reject(source.error ?? new Error("The local memory request failed."));
  });
}

/**
 * Validate a record read back from storage.
 *
 * IndexedDB is writable by any script on this origin, so it is untrusted input.
 * A record that no longer satisfies the shared schema must fail the read rather
 * than surface as a memory, which is the same discipline the encrypted
 * repository applies to decrypted records.
 */
function validateRecord(value: unknown): MemoryItem {
  if (typeof value !== "object" || value === null) {
    throw new Error("The local memory store contains a malformed record.");
  }
  return memoryItemSchema.parse(value);
}

export interface LocalMemoryRepositoryOptions {
  store: MemoryRecordStore;
  /** Seed the store from the synthetic conversation when it is empty. */
  seedIfEmpty?: boolean;
}

/**
 * The raw adapter: serves both ports over one record store, with no notion of
 * seeding. This is what the MemoryEngine ingests into during seeding, so it must
 * not itself wait on seeding or the two would deadlock.
 */
export class LocalMemoryRepository implements MemoryStore, MemoryRepository {
  private readonly store: MemoryRecordStore;
  private readonly shouldSeed: boolean;
  private seeding: Promise<void> | null = null;

  constructor(options: LocalMemoryRepositoryOptions) {
    this.store = options.store;
    this.shouldSeed = options.seedIfEmpty ?? true;
  }

  /**
   * Ingest the synthetic conversation once. Memoised, and skipped entirely when
   * the store already holds records, so a returning user's memories are never
   * overwritten by the seed.
   */
  seed(): Promise<void> {
    if (this.seeding) return this.seeding;

    this.seeding = (async () => {
      if (!this.shouldSeed) return;
      if ((await this.store.getAll()).length > 0) return;

      let counter = 0;
      await new MemoryEngine(this, new RuleBasedMemoryExtractor({ projectId: "neuron" }), {
        idFactory: () => `local-memory-${++counter}`,
        clock: () => new Date("2026-12-01T10:00:00.000Z")
      }).ingest(previewConversation);
    })();

    return this.seeding;
  }

  // --- MemoryStore: called by the engine during seeding, so never waits ---

  async listMemories(): Promise<MemoryItem[]> {
    return this.store.getAll();
  }

  async hasProcessedEvent(eventKey: string): Promise<boolean> {
    return this.store.hasEventKey(eventKey);
  }

  async commitIngestion(commit: IngestionCommit): Promise<boolean> {
    // Check the whole batch before writing any of it, so an event already
    // committed leaves the store untouched rather than half-seeded.
    for (const eventKey of commit.eventKeys) {
      if (await this.store.hasEventKey(eventKey)) return false;
    }
    for (const memory of commit.memories) {
      if (await this.store.get(memory.id)) return false;
    }
    for (const memory of commit.memories) await this.store.put(memory);
    for (const eventKey of commit.eventKeys) await this.store.putEventKey(eventKey);
    return true;
  }

  // --- MemoryRepository: used by the app, so waits for the seed -----------

  async getMemory(id: string): Promise<MemoryItem | null> {
    await this.seed();
    return this.store.get(id);
  }

  async compareAndSwap(updated: MemoryItem, expectedVersion: number): Promise<boolean> {
    await this.seed();
    const current = await this.store.get(updated.id);
    if (!current || current.version !== expectedVersion) return false;
    await this.store.put(updated);
    return true;
  }

  /**
   * Idempotent upsert for records arriving from a sync peer.
   *
   * compareAndSwap cannot create a record - it needs a current version to
   * compare against - so a record new to this store had no way in. This is the
   * write path a pulled record takes. A record already present with identical
   * content is a no-op, and one present with different content is refused rather
   * than overwritten, which is what lets the synchroniser report a conflict.
   */
  async upsertRecord(record: MemoryItem): Promise<"accepted" | "duplicate" | "conflict"> {
    await this.seed();
    const existing = await this.store.get(record.id);
    if (!existing) {
      await this.store.put(record);
      return "accepted";
    }
    if (existing.version === record.version && existing.updatedAt === record.updatedAt) {
      return "duplicate";
    }
    return "conflict";
  }
}

/**
 * The seeded face over a LocalMemoryRepository.
 *
 * Reads wait for the one-time ingestion, so the pages can never observe an empty
 * store. Writes also wait, so a caller cannot mutate a store that has not been
 * seeded. It is separate from LocalMemoryRepository because the engine calls
 * back into `listMemories` while seeding: one object cannot both cause that
 * dependency and wait on it.
 */
export class SeededMemoryRepository implements MemoryRepository {
  constructor(private readonly inner: LocalMemoryRepository) {}

  async listMemories(): Promise<MemoryItem[]> {
    await this.inner.seed();
    return this.inner.listMemories();
  }

  async getMemory(id: string): Promise<MemoryItem | null> {
    return this.inner.getMemory(id);
  }

  async compareAndSwap(updated: MemoryItem, expectedVersion: number): Promise<boolean> {
    return this.inner.compareAndSwap(updated, expectedVersion);
  }
}

/**
 * Chooses the IndexedDB driver in the browser and the in-memory one elsewhere.
 *
 * The returned pair exposes the raw store, so a caller that also wants to ingest
 * can; the app only needs the seeded repository.
 */
export function createLocalMemoryWorkspace(): {
  store: LocalMemoryRepository;
  repository: MemoryRepository;
} {
  const store = new LocalMemoryRepository({
    store:
      typeof globalThis.indexedDB === "undefined"
        ? new InMemoryRecordStore()
        : new IndexedDbRecordStore()
  });
  return { store, repository: new SeededMemoryRepository(store) };
}
