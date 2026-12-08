import type {
  EncryptedIngestionCommit,
  EncryptedMemoryEnvelope,
  EncryptedVaultStore
} from "./encrypted-memory-repository.js";

const DATABASE_VERSION = 1;
const MEMORY_STORE = "memory-envelopes";
const EVENT_STORE = "processed-event-tokens";

export interface IndexedDbEncryptedVaultStoreOptions {
  databaseName?: string;
  indexedDB?: IDBFactory | null;
}

interface StoredEventToken {
  token: string;
}

function asError(value: unknown, fallback: string): Error {
  return value instanceof Error ? value : new Error(fallback);
}

function cloneEnvelope(envelope: EncryptedMemoryEnvelope): EncryptedMemoryEnvelope {
  return {
    lookupToken: envelope.lookupToken,
    recordVersion: envelope.recordVersion,
    envelopeVersion: envelope.envelopeVersion,
    keyEpoch: envelope.keyEpoch,
    ciphertext: Uint8Array.from(envelope.ciphertext)
  };
}

/** Validate records read from IndexedDB: local browser storage is untrusted input. */
function parseStoredEnvelope(value: unknown): EncryptedMemoryEnvelope {
  if (typeof value !== "object" || value === null) {
    throw new Error("The local vault contains a malformed memory envelope.");
  }

  const record = value as Record<string, unknown>;
  const ciphertext = record.ciphertext;

  if (
    typeof record.lookupToken !== "string" ||
    record.lookupToken.length === 0 ||
    !Number.isSafeInteger(record.recordVersion) ||
    Number(record.recordVersion) < 1 ||
    !Number.isSafeInteger(record.envelopeVersion) ||
    Number(record.envelopeVersion) < 1 ||
    !Number.isSafeInteger(record.keyEpoch) ||
    Number(record.keyEpoch) < 1
  ) {
    throw new Error("The local vault contains invalid envelope metadata.");
  }

  let bytes: Uint8Array;
  if (ciphertext instanceof Uint8Array) {
    bytes = Uint8Array.from(ciphertext);
  } else if (ciphertext instanceof ArrayBuffer) {
    bytes = new Uint8Array(ciphertext.slice(0));
  } else {
    throw new Error("The local vault contains an invalid ciphertext value.");
  }

  if (bytes.byteLength === 0) {
    throw new Error("The local vault contains an empty ciphertext value.");
  }

  return {
    lookupToken: record.lookupToken,
    recordVersion: Number(record.recordVersion),
    envelopeVersion: Number(record.envelopeVersion),
    keyEpoch: Number(record.keyEpoch),
    ciphertext: bytes
  };
}

function validateNewEnvelope(value: EncryptedMemoryEnvelope): EncryptedMemoryEnvelope {
  return parseStoredEnvelope(value);
}

function validateTokens(tokens: string[], label: string): string[] {
  if (tokens.some((token) => typeof token !== "string" || token.length === 0)) {
    throw new Error(`The local vault received an invalid ${label} token.`);
  }
  if (new Set(tokens).size !== tokens.length) {
    throw new Error(`The local vault received duplicate ${label} tokens.`);
  }
  return [...tokens];
}

function openDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, DATABASE_VERSION);
    let settled = false;

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(MEMORY_STORE)) {
        database.createObjectStore(MEMORY_STORE, { keyPath: "lookupToken" });
      }
      if (!database.objectStoreNames.contains(EVENT_STORE)) {
        database.createObjectStore(EVENT_STORE, { keyPath: "token" });
      }
    };

    request.onsuccess = () => {
      const database = request.result;
      if (settled) {
        database.close();
        return;
      }
      settled = true;
      database.onversionchange = () => database.close();
      resolve(database);
    };

    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(request.error ?? new Error("Unable to open the local vault database."));
    };

    request.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(new Error("Opening the local vault database was blocked by another tab."));
    };
  });
}

/**
 * Browser-persistent storage for opaque encrypted memory envelopes.
 *
 * This class does not encrypt, decrypt, derive keys, or generate lookup tokens.
 * It accepts ciphertext envelopes only. A reviewed VaultCipher must be
 * supplied separately before this store can be connected to user data.
 */
export class IndexedDbEncryptedVaultStore implements EncryptedVaultStore {
  private readonly databasePromise: Promise<IDBDatabase>;

  constructor(options: IndexedDbEncryptedVaultStoreOptions = {}) {
    const factory = options.indexedDB === undefined ? globalThis.indexedDB : options.indexedDB;
    if (!factory) {
      throw new Error("IndexedDB is unavailable in this environment.");
    }

    const databaseName = options.databaseName ?? "neuron-local-vault";
    if (!databaseName.trim()) {
      throw new Error("The local vault database name cannot be empty.");
    }

    this.databasePromise = openDatabase(factory, databaseName);
  }

  async listMemoryEnvelopes(): Promise<EncryptedMemoryEnvelope[]> {
    const database = await this.databasePromise;

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(MEMORY_STORE, "readonly");
      const request = transaction.objectStore(MEMORY_STORE).getAll();
      let result: EncryptedMemoryEnvelope[] = [];
      let failure: Error | undefined;

      transaction.oncomplete = () => {
        if (failure) reject(failure);
        else resolve(result.map(cloneEnvelope));
      };
      transaction.onerror = () => {
        reject(failure ?? transaction.error ?? new Error("Unable to read local memory envelopes."));
      };
      transaction.onabort = () => {
        reject(
          failure ?? transaction.error ?? new Error("Reading local memory envelopes was aborted.")
        );
      };

      request.onsuccess = () => {
        try {
          if (!Array.isArray(request.result)) {
            throw new Error("The local vault returned an invalid memory collection.");
          }
          result = request.result.map(parseStoredEnvelope);
          const tokens = result.map((envelope) => envelope.lookupToken);
          if (new Set(tokens).size !== tokens.length) {
            throw new Error("The local vault contains duplicate memory lookup tokens.");
          }
        } catch (error) {
          failure = asError(error, "Unable to validate local memory envelopes.");
          transaction.abort();
        }
      };
    });
  }

  async getMemoryEnvelope(lookupToken: string): Promise<EncryptedMemoryEnvelope | null> {
    if (!lookupToken) throw new Error("A memory lookup token is required.");
    const database = await this.databasePromise;

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(MEMORY_STORE, "readonly");
      const request = transaction.objectStore(MEMORY_STORE).get(lookupToken);
      let result: EncryptedMemoryEnvelope | null = null;
      let failure: Error | undefined;

      transaction.oncomplete = () => {
        if (failure) reject(failure);
        else resolve(result ? cloneEnvelope(result) : null);
      };
      transaction.onerror = () => {
        reject(
          failure ?? transaction.error ?? new Error("Unable to read a local memory envelope.")
        );
      };
      transaction.onabort = () => {
        reject(
          failure ?? transaction.error ?? new Error("Reading a local memory envelope was aborted.")
        );
      };

      request.onsuccess = () => {
        try {
          result = request.result === undefined ? null : parseStoredEnvelope(request.result);
          if (result && result.lookupToken !== lookupToken) {
            throw new Error("The local vault returned a memory envelope for the wrong token.");
          }
        } catch (error) {
          failure = asError(error, "Unable to validate a local memory envelope.");
          transaction.abort();
        }
      };
    });
  }

  async hasProcessedEventToken(eventToken: string): Promise<boolean> {
    if (!eventToken) throw new Error("An event lookup token is required.");
    const database = await this.databasePromise;

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(EVENT_STORE, "readonly");
      const request = transaction.objectStore(EVENT_STORE).get(eventToken);
      let found = false;

      transaction.oncomplete = () => resolve(found);
      transaction.onerror = () => {
        reject(transaction.error ?? new Error("Unable to read processed event markers."));
      };
      transaction.onabort = () => {
        reject(transaction.error ?? new Error("Reading processed event markers was aborted."));
      };
      request.onsuccess = () => {
        const stored = request.result as StoredEventToken | undefined;
        found = stored?.token === eventToken;
      };
    });
  }

  async commitIngestion(commit: EncryptedIngestionCommit): Promise<boolean> {
    const eventTokens = validateTokens(commit.eventTokens, "event");
    const memories = commit.memories.map(validateNewEnvelope);
    const memoryTokens = validateTokens(
      memories.map((memory) => memory.lookupToken),
      "memory"
    );

    if (eventTokens.length === 0 && memories.length === 0) {
      throw new Error("An empty ingestion transaction cannot be committed.");
    }

    const database = await this.databasePromise;

    return new Promise((resolve, reject) => {
      const transaction = database.transaction([MEMORY_STORE, EVENT_STORE], "readwrite");
      const memoryStore = transaction.objectStore(MEMORY_STORE);
      const eventStore = transaction.objectStore(EVENT_STORE);
      let pendingChecks = memoryTokens.length + eventTokens.length;
      let duplicate = false;
      let failure: Error | undefined;

      const finishChecks = () => {
        if (pendingChecks !== 0 || duplicate || failure) return;

        try {
          for (const memory of memories) {
            memoryStore.put(cloneEnvelope(memory));
          }
          for (const token of eventTokens) {
            eventStore.put({ token } satisfies StoredEventToken);
          }
        } catch (error) {
          failure = asError(error, "Unable to queue the local vault ingestion transaction.");
          transaction.abort();
        }
      };

      transaction.oncomplete = () => {
        if (failure) reject(failure);
        else resolve(!duplicate);
      };
      transaction.onerror = () => {
        reject(
          failure ?? transaction.error ?? new Error("Unable to commit local vault ingestion.")
        );
      };
      transaction.onabort = () => {
        reject(failure ?? transaction.error ?? new Error("Local vault ingestion was aborted."));
      };

      for (const token of memoryTokens) {
        const request = memoryStore.get(token);
        request.onsuccess = () => {
          if (request.result !== undefined) duplicate = true;
          pendingChecks -= 1;
          finishChecks();
        };
      }

      for (const token of eventTokens) {
        const request = eventStore.get(token);
        request.onsuccess = () => {
          if (request.result !== undefined) duplicate = true;
          pendingChecks -= 1;
          finishChecks();
        };
      }
    });
  }

  async compareAndSwapMemory(
    lookupToken: string,
    expectedVersion: number,
    updatedInput: EncryptedMemoryEnvelope
  ): Promise<boolean> {
    if (!lookupToken || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
      throw new Error("The local vault compare-and-swap arguments are invalid.");
    }

    const updated = validateNewEnvelope(updatedInput);
    if (updated.lookupToken !== lookupToken || updated.recordVersion !== expectedVersion + 1) {
      throw new Error(
        "The updated envelope must match the lookup token and increment its version exactly once."
      );
    }

    const database = await this.databasePromise;

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(MEMORY_STORE, "readwrite");
      const store = transaction.objectStore(MEMORY_STORE);
      const request = store.get(lookupToken);
      let committed = false;
      let failure: Error | undefined;

      transaction.oncomplete = () => {
        if (failure) reject(failure);
        else resolve(committed);
      };
      transaction.onerror = () => {
        reject(
          failure ?? transaction.error ?? new Error("Unable to update a local memory envelope.")
        );
      };
      transaction.onabort = () => {
        reject(failure ?? transaction.error ?? new Error("The local memory update was aborted."));
      };

      request.onsuccess = () => {
        try {
          if (request.result === undefined) return;
          const current = parseStoredEnvelope(request.result);
          if (current.lookupToken !== lookupToken) {
            throw new Error("The stored memory lookup token does not match its key.");
          }
          if (current.recordVersion !== expectedVersion) return;

          store.put(cloneEnvelope(updated));
          committed = true;
        } catch (error) {
          failure = asError(error, "Unable to validate the current local memory envelope.");
          transaction.abort();
        }
      };
    });
  }

  async close(): Promise<void> {
    const database = await this.databasePromise;
    database.close();
  }
}
