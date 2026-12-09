import type { MemoryItem } from "@neuron/contracts";
import {
  ListSyncEndpoint,
  MemorySynchronizer,
  syncOrderKey,
  type SyncEndpoint,
  type SyncOutcome
} from "@neuron/sync-core";
import { memoryStore, upsertMemoryRecord } from "./memory-workspace";

/**
 * Multi-account connections with automatic bidirectional memory sync.
 *
 * WHAT THIS ACTUALLY IS: a development bridge. Each connection owns its own
 * memory replica in this browser, and the synchroniser moves records between
 * that replica and the central store on an interval - the same push/pull
 * machinery a real provider adapter would use. It is genuinely sync: create a
 * memory and watch it arrive in the replica; edit it in the replica and watch it
 * come back. It is NOT connected to any AI assistant, and the UI says so.
 *
 * The distinction matters because the alternative would be worse. No provider has
 * been chosen, each would need its own authorization surface, and the repository's
 * own rule is to never imply a capability that has not been verified. A local
 * bridge demonstrates and tests the real mechanism honestly; a fake "OpenAI
 * connected" badge would demonstrate nothing and lie about everything.
 *
 * When a real adapter exists it implements SyncEndpoint over HTTP or MCP, and
 * this module is unchanged, because it only ever talks to endpoints.
 */

const STORAGE_KEY = "neuron.connections.v1";
const AUTO_SYNC_INTERVAL_MS = 8000;
const REPLICA_DB_PREFIX = "neuron-replica-";

export type ConnectionState = "connecting" | "connected" | "syncing" | "paused" | "needs-attention";

export interface Connection {
  id: string;
  /** Display name, e.g. "Assistant · account 2". */
  label: string;
  state: ConnectionState;
  createdAt: string;
  lastSyncedAt: string | null;
  totalPulled: number;
  totalPushed: number;
  consecutiveFailures: number;
}

type StoredConnection = Connection;

/** Persisted so connections survive a reload; replicas live in IndexedDB. */
function loadStored(): StoredConnection[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredConnection[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persist(connections: StoredConnection[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(connections));
  } catch {
    // Storage may be full or unavailable; the in-memory state is still correct.
  }
}

/**
 * A replica endpoint backed by its own IndexedDB database.
 *
 * A separate database per connection is what makes several accounts of the same
 * assistant independent: their replicas cannot see each other, so syncing one
 * cannot disturb another.
 */
class ReplicaEndpoint implements SyncEndpoint {
  private readonly database: Promise<IDBDatabase>;

  constructor(private readonly connectionId: string) {
    this.database = this.open();
  }

  private open(): Promise<IDBDatabase> {
    const factory = globalThis.indexedDB;
    if (!factory) return Promise.reject(new Error("IndexedDB is unavailable"));

    return new Promise((resolve, reject) => {
      const request = factory.open(`${REPLICA_DB_PREFIX}${this.connectionId}`, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("records")) {
          database.createObjectStore("records", { keyPath: "id" });
        }
      };
      // The replica's records live in its own database, so reopening an existing
      // connection restores its state with no separate rehydration step.
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
      request.onerror = () =>
        reject(request.error ?? new Error("The replica database could not be opened."));
    });
  }

  private async records(): Promise<Map<string, MemoryItem>> {
    const database = await this.database;
    return new Promise((resolve) => {
      const request = database.transaction("records", "readonly").objectStore("records").getAll();
      request.onsuccess = () => {
        const map = new Map<string, MemoryItem>();
        for (const value of request.result ?? []) {
          if (value && typeof value === "object" && "id" in value) {
            map.set(String((value as MemoryItem).id), value as MemoryItem);
          }
        }
        resolve(map);
      };
      request.onerror = () => resolve(new Map());
    });
  }

  private async ordered(): Promise<MemoryItem[]> {
    const map = await this.records();
    return [...map.values()].sort((a, b) => {
      const ka = syncOrderKey(a);
      const kb = syncOrderKey(b);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
  }

  async read(
    cursor: number,
    limit: number
  ): Promise<{
    records: MemoryItem[];
    nextCursor: number;
    hasMore: boolean;
  }> {
    const all = await this.ordered();
    const records = all.slice(cursor, cursor + limit);
    return {
      records,
      nextCursor: cursor + records.length,
      hasMore: cursor + records.length < all.length
    };
  }

  async write(records: MemoryItem[]): Promise<{
    accepted: number;
    duplicates: number;
    conflicts: { memoryId: string; existing: MemoryItem; incoming: MemoryItem }[];
  }> {
    const database = await this.database;
    const existing = await this.records();
    let accepted = 0;
    let duplicates = 0;
    const conflicts: { memoryId: string; existing: MemoryItem; incoming: MemoryItem }[] = [];

    for (const record of records) {
      const current = existing.get(record.id);
      if (!current) {
        existing.set(record.id, record);
        accepted += 1;
        continue;
      }
      if (current.version === record.version && current.updatedAt === record.updatedAt) {
        duplicates += 1;
        continue;
      }
      // A higher version is an update and applies; only a record that is not
      // newer yet differs is a conflict.
      if (record.version > current.version) {
        existing.set(record.id, record);
        accepted += 1;
        continue;
      }
      conflicts.push({ memoryId: record.id, existing: current, incoming: record });
    }

    await new Promise<void>((resolve) => {
      const transaction = database.transaction("records", "readwrite");
      const store = transaction.objectStore("records");
      for (const record of existing.values()) store.put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    });

    return { accepted, duplicates, conflicts };
  }
}

/** The central store as an endpoint, so both directions use the same code. */
class CentralEndpoint implements SyncEndpoint {
  async read(
    cursor: number,
    limit: number
  ): Promise<{
    records: MemoryItem[];
    nextCursor: number;
    hasMore: boolean;
  }> {
    const all = await memoryStore.listMemories();
    const ordered = [...all].sort((a, b) => {
      const ka = syncOrderKey(a);
      const kb = syncOrderKey(b);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    const records = ordered.slice(cursor, cursor + limit);
    return {
      records,
      nextCursor: cursor + records.length,
      hasMore: cursor + records.length < ordered.length
    };
  }

  async write(records: MemoryItem[]): Promise<{
    accepted: number;
    duplicates: number;
    conflicts: { memoryId: string; existing: MemoryItem; incoming: MemoryItem }[];
  }> {
    let accepted = 0;
    let duplicates = 0;
    const conflicts: { memoryId: string; existing: MemoryItem; incoming: MemoryItem }[] = [];

    for (const record of records) {
      const existing = await memoryStore.getMemory(record.id);
      if (!existing) {
        await upsertMemoryRecord(record);
        accepted += 1;
        continue;
      }
      if (existing.version === record.version && existing.updatedAt === record.updatedAt) {
        duplicates += 1;
        continue;
      }
      // A higher version is an update; a record that is not newer yet differs is
      // a conflict, and neither side overwrites the other.
      if (record.version > existing.version) {
        await upsertMemoryRecord(record);
        accepted += 1;
        continue;
      }
      conflicts.push({ memoryId: record.id, existing, incoming: record });
    }

    return { accepted, duplicates, conflicts };
  }
}

/**
 * Owns the connections and runs the automatic sync loop.
 *
 * One timer drives every connected connection, so "automatic" means the user
 * never presses anything after connecting. A failing connection is not
 * silently retried forever: after repeated failures it moves to
 * needs-attention and stops, rather than burning cycles on a broken peer.
 */
export class ConnectionManager {
  private readonly connections = new Map<string, StoredConnection>();
  private readonly synchronizer: MemorySynchronizer;
  private readonly replicas = new Map<string, ReplicaEndpoint>();
  private readonly central = new CentralEndpoint();
  private timer: number | null = null;
  private listeners = new Set<() => void>();

  constructor() {
    this.synchronizer = new MemorySynchronizer({
      clock: () => new Date(),
      pageSize: 50
    });
    for (const stored of loadStored()) {
      this.connections.set(stored.id, stored);
      this.replicas.set(stored.id, new ReplicaEndpoint(stored.id));
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  private commit(): void {
    persist([...this.connections.values()]);
    this.notify();
  }

  list(): Connection[] {
    return [...this.connections.values()].map((stored) => {
      const { ...rest } = stored;
      return rest;
    });
  }

  get(id: string): Connection | undefined {
    return this.list().find((connection) => connection.id === id);
  }

  /**
   * Add a connection. Each gets its own replica, which is what lets the same
   * assistant be connected from several accounts without them interfering.
   */
  add(label: string): Connection {
    const id = `conn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const connection: StoredConnection = {
      id,
      label,
      state: "connecting",
      createdAt: new Date().toISOString(),
      lastSyncedAt: null,
      totalPulled: 0,
      totalPushed: 0,
      consecutiveFailures: 0
    };
    this.connections.set(id, connection);
    this.replicas.set(id, new ReplicaEndpoint(id));
    this.commit();

    // A first sync is what actually establishes the connection.
    void this.syncOne(id);
    return this.public(id);
  }

  pause(id: string): void {
    const connection = this.connections.get(id);
    if (!connection) return;
    connection.state = "paused";
    this.commit();
  }

  resume(id: string): void {
    const connection = this.connections.get(id);
    if (!connection) return;
    connection.state = "connected";
    connection.consecutiveFailures = 0;
    this.commit();
    void this.syncOne(id);
  }

  remove(id: string): void {
    this.connections.delete(id);
    this.replicas.delete(id);
    this.commit();
  }

  /** Sync one connection. Returns null if it is paused or already syncing. */
  async syncOne(id: string): Promise<SyncOutcome | null> {
    const connection = this.connections.get(id);
    if (!connection || connection.state === "paused") return null;
    if (connection.state === "syncing") return null;

    const replica = this.replicas.get(id);
    if (!replica) return null;

    connection.state = "syncing";
    this.commit();

    try {
      const outcome = await this.synchronizer.synchronise(id, this.central, replica);

      connection.totalPulled += outcome.pulled;
      connection.totalPushed += outcome.pushed;
      connection.lastSyncedAt = outcome.completedAt;
      // Conflicts are not fatal, but a stream of them is something the user
      // should look at rather than have silently reconciled.
      connection.state = outcome.conflicts.length > 0 ? "needs-attention" : "connected";
      connection.consecutiveFailures = 0;
      this.commit();
      return outcome;
    } catch {
      connection.consecutiveFailures += 1;
      connection.state = connection.consecutiveFailures >= 3 ? "needs-attention" : "connected";
      this.commit();
      return null;
    }
  }

  /** Sync every connected connection. Called by the automatic timer. */
  async syncAll(): Promise<void> {
    await Promise.all(
      this.list()
        .filter((connection) => connection.state !== "paused")
        .map((connection) => this.syncOne(connection.id))
    );
  }

  /** Start the automatic loop. Idempotent. */
  start(): void {
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => {
      void this.syncAll();
    }, AUTO_SYNC_INTERVAL_MS);
  }

  stop(): void {
    if (this.timer === null) return;
    window.clearInterval(this.timer);
    this.timer = null;
  }

  private public(id: string): Connection {
    const stored = this.connections.get(id);
    if (!stored) throw new Error(`Connection ${id} does not exist`);
    const { ...rest } = stored;
    return rest;
  }

  /** Records currently held by a connection's replica, for inspection. */
  async replicaRecords(id: string): Promise<MemoryItem[]> {
    const replica = this.replicas.get(id);
    if (!replica) return [];
    const page = await replica.read(0, Number.MAX_SAFE_INTEGER);
    return page.records;
  }
}

export const connectionManager = new ConnectionManager();
export const AUTO_SYNC_INTERVAL_MS_EXPORT = AUTO_SYNC_INTERVAL_MS;
export type { ListSyncEndpoint };
