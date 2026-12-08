import { describe, expect, it } from "vitest";
import { IndexedDbEncryptedVaultStore } from "./indexeddb-encrypted-vault-store";
import type {
  EncryptedIngestionCommit,
  EncryptedMemoryEnvelope
} from "./encrypted-memory-repository";

type RequestHandler = ((event: Event) => void) | null;

interface FakeRequest<T> {
  result: T;
  error: Error | null;
  onsuccess: RequestHandler;
  onerror: RequestHandler;
}

function copyValue<T>(value: T): T {
  if (value instanceof Uint8Array) return Uint8Array.from(value) as T;
  if (Array.isArray(value)) return value.map(copyValue) as T;
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, copyValue(item)])
    ) as T;
  }
  return value;
}

class FakeObjectStore {
  constructor(
    private readonly transaction: FakeTransaction,
    private readonly records: Map<IDBValidKey, unknown>,
    private readonly keyPath: string
  ) {}

  get(key: IDBValidKey): IDBRequest {
    return this.transaction.request(() => copyValue(this.records.get(key)));
  }

  getAll(): IDBRequest {
    return this.transaction.request(() => [...this.records.values()].map(copyValue));
  }

  put(value: unknown): IDBRequest {
    return this.transaction.request(() => {
      if (typeof value !== "object" || value === null) {
        throw new Error("Invalid fake IndexedDB record.");
      }
      const key = (value as Record<string, unknown>)[this.keyPath];
      if (typeof key !== "string" || !key) {
        throw new Error("Missing fake IndexedDB key.");
      }
      this.records.set(key, copyValue(value));
      return key;
    });
  }
}

class FakeTransaction {
  oncomplete: RequestHandler = null;
  onerror: RequestHandler = null;
  onabort: RequestHandler = null;
  error: Error | null = null;

  private pending = 0;
  private aborted = false;
  private completionQueued = false;

  constructor(private readonly database: FakeDatabase) {}

  objectStore(name: string): IDBObjectStore {
    const store = this.database.getStore(name);
    return new FakeObjectStore(this, store.records, store.keyPath) as unknown as IDBObjectStore;
  }

  request<T>(operation: () => T): IDBRequest<T> {
    const request: FakeRequest<T> = {
      result: undefined as T,
      error: null,
      onsuccess: null,
      onerror: null
    };
    this.pending += 1;

    queueMicrotask(() => {
      if (this.aborted) return;
      try {
        request.result = operation();
        request.onsuccess?.(new Event("success"));
      } catch (error) {
        request.error =
          error instanceof Error ? error : new Error("Fake IndexedDB request failed.");
        request.onerror?.(new Event("error"));
        this.abort();
      } finally {
        this.pending -= 1;
        this.scheduleCompletion();
      }
    });

    return request as unknown as IDBRequest<T>;
  }

  abort(): void {
    if (this.aborted) return;
    this.aborted = true;
    queueMicrotask(() => this.onabort?.(new Event("abort")));
  }

  private scheduleCompletion(): void {
    if (this.pending !== 0 || this.aborted || this.completionQueued) return;
    this.completionQueued = true;
    queueMicrotask(() => {
      this.completionQueued = false;
      if (this.pending === 0 && !this.aborted) {
        this.oncomplete?.(new Event("complete"));
      }
    });
  }
}

class FakeDatabase {
  readonly objectStoreNames = {
    contains: (name: string) => this.stores.has(name)
  };
  onversionchange: (() => void) | null = null;
  private readonly stores = new Map<
    string,
    {
      keyPath: string;
      records: Map<IDBValidKey, unknown>;
    }
  >();

  createObjectStore(name: string, options: IDBObjectStoreParameters): IDBObjectStore {
    if (this.stores.has(name)) throw new Error("Object store already exists.");
    this.stores.set(name, { keyPath: String(options.keyPath), records: new Map() });
    return {} as IDBObjectStore;
  }

  getStore(name: string) {
    const store = this.stores.get(name);
    if (!store) throw new Error(`Unknown object store: ${name}`);
    return store;
  }

  transaction(storeNames: string | string[], _mode?: IDBTransactionMode): IDBTransaction {
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    for (const name of names) this.getStore(name);
    return new FakeTransaction(this) as unknown as IDBTransaction;
  }

  close(): void {}
}

class FakeIndexedDbFactory {
  private readonly databases = new Map<string, FakeDatabase>();

  open(name: string, _version?: number): IDBOpenDBRequest {
    const request: {
      result: IDBDatabase;
      error: Error | null;
      onupgradeneeded: RequestHandler;
      onsuccess: RequestHandler;
      onerror: RequestHandler;
      onblocked: RequestHandler;
    } = {
      result: undefined as unknown as IDBDatabase,
      error: null,
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
      onblocked: null
    };

    queueMicrotask(() => {
      try {
        let database = this.databases.get(name);
        const isNew = !database;
        if (!database) {
          database = new FakeDatabase();
          this.databases.set(name, database);
        }
        request.result = database as unknown as IDBDatabase;
        if (isNew) request.onupgradeneeded?.(new Event("upgradeneeded"));
        request.onsuccess?.(new Event("success"));
      } catch (error) {
        request.error = error instanceof Error ? error : new Error("Fake database open failed.");
        request.onerror?.(new Event("error"));
      }
    });

    return request as unknown as IDBOpenDBRequest;
  }

  dump(name: string, storeName: string): unknown[] {
    const database = this.databases.get(name);
    return database ? [...database.getStore(storeName).records.values()].map(copyValue) : [];
  }
}

function envelope(
  lookupToken: string,
  recordVersion = 1,
  ciphertext: number[] = [17, 29, 41]
): EncryptedMemoryEnvelope {
  return {
    lookupToken,
    recordVersion,
    envelopeVersion: 1,
    keyEpoch: 1,
    ciphertext: Uint8Array.from(ciphertext)
  };
}

function createStore(factory: FakeIndexedDbFactory, databaseName = "test-neuron-vault") {
  return new IndexedDbEncryptedVaultStore({
    databaseName,
    indexedDB: factory as unknown as IDBFactory
  });
}

describe("IndexedDbEncryptedVaultStore", () => {
  it("persists ciphertext envelopes and opaque event tokens across store instances", async () => {
    const factory = new FakeIndexedDbFactory();
    const firstStore = createStore(factory);
    const commit: EncryptedIngestionCommit = {
      eventTokens: ["opaque-event-token"],
      memories: [envelope("opaque-memory-token")]
    };

    expect(await firstStore.commitIngestion(commit)).toBe(true);
    await firstStore.close();

    const reopenedStore = createStore(factory);
    expect(await reopenedStore.listMemoryEnvelopes()).toEqual(commit.memories);
    expect(await reopenedStore.getMemoryEnvelope("opaque-memory-token")).toEqual(
      commit.memories[0]
    );
    expect(await reopenedStore.hasProcessedEventToken("opaque-event-token")).toBe(true);

    const persisted = factory.dump("test-neuron-vault", "memory-envelopes");
    expect(JSON.stringify(persisted)).not.toContain("plain memory content");
    expect(persisted).toHaveLength(1);
    await reopenedStore.close();
  });

  it("commits records and event markers atomically when either side is a duplicate", async () => {
    const factory = new FakeIndexedDbFactory();
    const store = createStore(factory);

    expect(
      await store.commitIngestion({
        eventTokens: ["event-a"],
        memories: [envelope("memory-a")]
      })
    ).toBe(true);

    // The existing memory makes the second batch a duplicate. Its new event
    // marker must not be written independently.
    expect(
      await store.commitIngestion({
        eventTokens: ["event-b"],
        memories: [envelope("memory-a")]
      })
    ).toBe(false);

    expect(await store.hasProcessedEventToken("event-b")).toBe(false);
    expect(await store.listMemoryEnvelopes()).toHaveLength(1);
    await store.close();
  });

  it("rejects a repeated event token without writing its new memory", async () => {
    const factory = new FakeIndexedDbFactory();
    const store = createStore(factory);

    expect(
      await store.commitIngestion({
        eventTokens: ["event-a"],
        memories: [envelope("memory-a")]
      })
    ).toBe(true);

    expect(
      await store.commitIngestion({
        eventTokens: ["event-a"],
        memories: [envelope("memory-b")]
      })
    ).toBe(false);

    expect(await store.getMemoryEnvelope("memory-b")).toBeNull();
    await store.close();
  });

  it("uses atomic version compare-and-swap and rejects stale writers", async () => {
    const factory = new FakeIndexedDbFactory();
    const store = createStore(factory);

    await store.commitIngestion({
      eventTokens: ["event-a"],
      memories: [envelope("memory-a")]
    });

    expect(
      await store.compareAndSwapMemory("memory-a", 1, envelope("memory-a", 2, [2, 4, 6]))
    ).toBe(true);

    expect(
      await store.compareAndSwapMemory("memory-a", 1, envelope("memory-a", 2, [9, 9, 9]))
    ).toBe(false);

    expect(await store.getMemoryEnvelope("memory-a")).toEqual(envelope("memory-a", 2, [2, 4, 6]));
    await store.close();
  });

  it("retains tombstone envelopes as ordinary versioned ciphertext records", async () => {
    const factory = new FakeIndexedDbFactory();
    const store = createStore(factory);

    await store.commitIngestion({
      eventTokens: ["event-a"],
      memories: [envelope("memory-a")]
    });

    // Lifecycle data is encrypted inside the payload; storage only sees the
    // new record version and opaque ciphertext.
    expect(
      await store.compareAndSwapMemory("memory-a", 1, envelope("memory-a", 2, [0, 0, 0, 1]))
    ).toBe(true);

    const records = await store.listMemoryEnvelopes();
    expect(records).toHaveLength(1);
    expect(records[0]?.recordVersion).toBe(2);
    await store.close();
  });

  it("fails closed on malformed envelopes and duplicate batch tokens", async () => {
    const factory = new FakeIndexedDbFactory();
    const store = createStore(factory);

    await expect(
      store.commitIngestion({
        eventTokens: ["event-a"],
        memories: [{ ...envelope("memory-a"), ciphertext: new Uint8Array() }]
      })
    ).rejects.toThrow(/empty ciphertext/i);

    await expect(
      store.commitIngestion({
        eventTokens: ["event-a", "event-a"],
        memories: [envelope("memory-a")]
      })
    ).rejects.toThrow(/duplicate event tokens/i);

    expect(await store.listMemoryEnvelopes()).toEqual([]);
    await store.close();
  });

  it("requires IndexedDB rather than silently falling back to plaintext storage", () => {
    expect(
      () =>
        new IndexedDbEncryptedVaultStore({
          indexedDB: null
        })
    ).toThrow(/IndexedDB is unavailable/i);
  });
});
