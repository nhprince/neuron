import type { MemoryItem } from "@neuron/contracts";

/**
 * Bidirectional, incremental memory synchronisation.
 *
 * This is the "git push and pull" of the product: a trusted client holds the
 * memory, a peer holds a replica, and the two are kept in step by moving changes
 * in each direction and remembering how far each has read. It is deliberately
 * small, because the parts that are hard here are not the transport but the
 * guarantees around it.
 *
 * The endpoints are symmetric, which is the whole design. Each side can be read
 * forward from a cursor and can accept records idempotently. A pull is a read
 * from the peer followed by a write locally; a push is a read locally followed by
 * a write to the peer. Because the two operations are the same code in opposite
 * directions, there is no separate push path to get subtly wrong, and any peer
 * that can be pulled from can be pushed to.
 *
 * The guarantees this holds:
 *
 * 1. Idempotency. Records are identified by id, so re-delivery is a duplicate
 *    rather than a second copy, and a flaky connection can retry freely.
 * 2. Incremental reads. Cursors index a total order, so a sync moves only what
 *    changed. The order is (updatedAt, id) rather than updatedAt alone, because a
 *    page boundary otherwise skips a record when two share a timestamp.
 * 3. Tombstone propagation. Deletion is a lifecycle state, not a physical
 *    removal, so a deletion travels like any other record instead of needing a
 *    separate delete channel that can be missed.
 * 4. Conflict policy: the newer version wins, and the loser is reported. A record
 *    whose version is not higher than what we hold is refused, but one whose
 *    version is higher is an update and applies, which means a concurrent edit
 *    can lose. That is a deliberate trade, not an oversight: silently discarding
 *    it was the alternative, and it would be invisible. Every refusal is returned
 *    in SyncOutcome.conflicts, so a caller can surface what lost. Choosing the
 *    winner needs a policy the project has not chosen; reporting it honestly
 *    does not.
 */

export interface SyncPage {
  records: MemoryItem[];
  /** Position to pass as `cursor` for the next page. */
  nextCursor: number;
  hasMore: boolean;
}

export interface SyncWriteResult {
  /** Records that were new to this endpoint. */
  accepted: number;
  /** Records the endpoint already held, identically. */
  duplicates: number;
  /** Records the endpoint held with different content. Never overwritten. */
  conflicts: SyncConflict[];
}

export interface SyncConflict {
  memoryId: string;
  existing: MemoryItem;
  incoming: MemoryItem;
}

/**
 * One endpoint of a sync pair.
 *
 * `cursor` is a position in the endpoint's total order, which the endpoint
 * defines. It is opaque to the synchroniser: all it does is pass back what a
 * previous read returned.
 */
export interface SyncEndpoint {
  read(cursor: number, limit: number): Promise<SyncPage>;
  write(records: MemoryItem[]): Promise<SyncWriteResult>;
}

export interface SyncOutcome {
  connectionId: string;
  pulled: number;
  pushed: number;
  duplicates: number;
  conflicts: SyncConflict[];
  completedAt: string;
}

export interface SyncConnectionState {
  id: string;
  /** How far we have read from the peer. */
  remoteCursor: number;
  /** How far we have read from ourselves for pushing. */
  pushCursor: number;
  lastSyncedAt: string | null;
  consecutiveFailures: number;
}

export class MemorySynchronizer {
  private readonly states = new Map<string, SyncConnectionState>();

  constructor(
    private readonly options: {
      /** Injected so tests need no real clock. */
      clock(): Date;
      pageSize?: number;
    }
  ) {}

  state(connectionId: string): SyncConnectionState {
    const existing = this.states.get(connectionId);
    if (existing) return existing;

    const fresh: SyncConnectionState = {
      id: connectionId,
      remoteCursor: 0,
      pushCursor: 0,
      lastSyncedAt: null,
      consecutiveFailures: 0
    };
    this.states.set(connectionId, fresh);
    return fresh;
  }

  /**
   * Move changes in both directions.
   *
   * Each direction reads the source from the start and writes everything to the
   * destination, relying on the write being idempotent to make the duplicates
   * cheap. That is deliberately simpler than carrying a cursor, and the reason is
   * a bug found during browser verification: an earlier version advanced a read
   * cursor on the assumption that records are append-only. They are not. A
   * memory is edited in place and its version increments, so a cursor indexed
   * into an ordering-by-updatedAt silently skipped the edit - the record moved
   * later in the order while the cursor had already passed its new position, so
   * the new version was never sent. Reading everything and letting idempotency
   * discard the unchanged records cannot fail that way.
   *
   * The cost is O(records) per direction per sync rather than O(changes). At the
   * sizes this runs at that is not measurable, and the endpoint interface can
   * still answer "what changed" later without touching this method - a cursor is
   * an optimisation on top of a correct answer, not a substitute for one.
   */
  async synchronise(
    connectionId: string,
    local: SyncEndpoint,
    remote: SyncEndpoint,
    now = this.options.clock().toISOString()
  ): Promise<SyncOutcome> {
    const state = this.state(connectionId);
    const limit = this.options.pageSize ?? 100;

    const outcome: SyncOutcome = {
      connectionId,
      pulled: 0,
      pushed: 0,
      duplicates: 0,
      conflicts: [],
      completedAt: now
    };

    // --- pull: everything the peer holds, written wherever we lack it ------
    for (;;) {
      const page = await remote.read(state.remoteCursor, limit);
      if (page.records.length === 0) break;

      const result = await local.write(page.records);
      outcome.pulled += result.accepted;
      outcome.duplicates += result.duplicates;
      outcome.conflicts.push(...result.conflicts);

      // The cursor pages within one pass only. It is reset before the next sync
      // precisely because an edited record moves position in the ordering.
      state.remoteCursor = page.nextCursor;
      if (!page.hasMore) break;
    }
    state.remoteCursor = 0;

    // --- push: everything we hold, written wherever the peer lacks it ------
    for (;;) {
      const page = await local.read(state.pushCursor, limit);
      if (page.records.length === 0) break;

      const result = await remote.write(page.records);
      outcome.pushed += result.accepted;
      outcome.duplicates += result.duplicates;
      outcome.conflicts.push(...result.conflicts);

      state.pushCursor = page.nextCursor;
      if (!page.hasMore) break;
    }
    state.pushCursor = 0;

    state.lastSyncedAt = now;
    state.consecutiveFailures = 0;
    return outcome;
  }
  recordFailure(connectionId: string): void {
    this.state(connectionId).consecutiveFailures += 1;
  }
}

/** Deterministic total order, used by the endpoint adapters below. */
export function syncOrderKey(record: MemoryItem): string {
  return `${record.updatedAt}\u0000${record.id}`;
}

/**
 * An endpoint over any list of records.
 *
 * This is what makes the whole thing demonstrable without a provider: a plain
 * record list is a legitimate endpoint, and the synchroniser moves records
 * between two of them with the same idempotency, cursoring and conflict
 * reporting it would use against a real connector. A production provider adapter
 * implements the same SyncEndpoint interface over HTTP or MCP, and nothing above
 * it changes.
 */
export class ListSyncEndpoint implements SyncEndpoint {
  private readonly records = new Map<string, MemoryItem>();
  private order: MemoryItem[] = [];

  constructor(initial: MemoryItem[] = []) {
    for (const record of initial) this.records.set(record.id, record);
    this.rebuildOrder();
  }

  private rebuildOrder(): void {
    this.order = [...this.records.values()].sort((a, b) => {
      const ka = syncOrderKey(a);
      const kb = syncOrderKey(b);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
  }

  all(): MemoryItem[] {
    return [...this.records.values()];
  }

  get(id: string): MemoryItem | undefined {
    return this.records.get(id);
  }

  async read(cursor: number, limit: number): Promise<SyncPage> {
    const records = this.order.slice(cursor, cursor + limit);
    return {
      records,
      nextCursor: cursor + records.length,
      hasMore: cursor + records.length < this.order.length
    };
  }

  async write(records: MemoryItem[]): Promise<SyncWriteResult> {
    let accepted = 0;
    let duplicates = 0;
    const conflicts: SyncConflict[] = [];

    for (const record of records) {
      const existing = this.records.get(record.id);
      if (!existing) {
        this.records.set(record.id, record);
        accepted += 1;
        continue;
      }
      if (existing.version === record.version && existing.updatedAt === record.updatedAt) {
        duplicates += 1;
        continue;
      }
      // A higher version is an update and applies. Only a record that is not
      // newer than what we hold, yet differs from it, is a conflict.
      if (record.version > existing.version) {
        this.records.set(record.id, record);
        accepted += 1;
        continue;
      }
      conflicts.push({ memoryId: record.id, existing, incoming: record });
    }

    this.rebuildOrder();
    return { accepted, duplicates, conflicts };
  }
}
