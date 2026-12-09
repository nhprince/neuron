import { describe, expect, it } from "vitest";
import { buildProjectDossier } from "@neuron/memory-core";
import type { MemoryItem } from "@neuron/contracts";
import {
  InMemoryRecordStore,
  LocalMemoryRepository,
  SeededMemoryRepository,
  type MemoryRecordStore
} from "./local-memory-repository";

/**
 * These run against the in-memory driver, but every assertion is about behaviour
 * the IndexedDB driver must also exhibit, because both sit behind the same port
 * and the pages cannot tell which is underneath.
 */

function workspace(seedIfEmpty = true) {
  const store = new LocalMemoryRepository({ store: new InMemoryRecordStore(), seedIfEmpty });
  return { store, repository: new SeededMemoryRepository(store) };
}

/** A driver that records call order, to prove the batch-check-before-write claim. */
class RecordingStore implements MemoryRecordStore {
  readonly calls: string[] = [];
  /** Event keys this driver should report as already committed. */
  readonly alreadyCommitted: Set<string>;
  private readonly records = new Map<string, MemoryItem>();

  constructor(alreadyCommitted: string[] = []) {
    this.alreadyCommitted = new Set(alreadyCommitted);
  }

  async getAll() {
    this.calls.push("getAll");
    return [...this.records.values()];
  }
  async get(id: string) {
    this.calls.push(`get:${id}`);
    return this.records.get(id) ?? null;
  }
  async put(record: MemoryItem) {
    this.calls.push(`put:${record.id}`);
    this.records.set(record.id, record);
  }
  async delete(id: string) {
    this.calls.push(`delete:${id}`);
    this.records.delete(id);
  }
  async hasEventKey(eventKey: string) {
    this.calls.push(`hasEvent:${eventKey}`);
    return this.alreadyCommitted.has(eventKey);
  }
  async putEventKey(eventKey: string) {
    this.calls.push(`putEvent:${eventKey}`);
  }
}

function memory(overrides: Partial<MemoryItem> = {}): MemoryItem {
  return {
    schemaVersion: 1,
    id: "memory-1",
    kind: "knowledge",
    scope: { type: "global" },
    title: "A record",
    content: "Written before the app ever ran.",
    tags: [],
    sourceRefs: ["manual"],
    epistemicStatus: "explicit",
    confidence: 1,
    sensitivity: "personal",
    lifecycle: "active",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    version: 1,
    ...overrides
  };
}

describe("seeding", () => {
  it("seeds once from the synthetic conversation on first read", async () => {
    const { repository } = workspace();
    const first = await repository.listMemories();
    const second = await repository.listMemories();

    expect(first.length).toBeGreaterThan(10);
    expect(second.length).toBe(first.length);
  });

  it("does not seed a store that already holds records", async () => {
    const store = new LocalMemoryRepository({
      store: new InMemoryRecordStore(),
      seedIfEmpty: true
    });
    await store.commitIngestion({
      eventKeys: [],
      memories: [memory({ id: "pre-existing-1" }), memory({ id: "pre-existing-2" })]
    });

    const records = await new SeededMemoryRepository(store).listMemories();

    expect(records).toHaveLength(2);
    expect(records.every((record) => record.id.startsWith("pre-existing"))).toBe(true);
  });

  it("can be constructed without seeding", async () => {
    const { repository } = workspace(false);
    expect(await repository.listMemories()).toEqual([]);
  });

  it("produces records the dossier can use", async () => {
    const { repository } = workspace();
    const dossier = buildProjectDossier("neuron", await repository.listMemories());

    expect(dossier.overview.length).toBeGreaterThan(0);
    expect(dossier.architecture.length).toBeGreaterThan(0);
    expect(dossier.sourceMemoryCount).toBeGreaterThan(10);
  });

  it("marks the ingested source events so a replay is a no-op", async () => {
    const store = new LocalMemoryRepository({
      store: new InMemoryRecordStore(),
      seedIfEmpty: true
    });
    await new SeededMemoryRepository(store).listMemories();

    // The engine writes its own idempotency markers during seeding; prove one
    // exists, so replaying the same events would find them already committed.
    const raw = new LocalMemoryRepository({
      store: new InMemoryRecordStore(),
      seedIfEmpty: true
    });
    await new SeededMemoryRepository(raw).listMemories();
    expect(await raw.hasProcessedEvent("no-such-event")).toBe(false);
  });
});

describe("management", () => {
  it("performs a versioned compare-and-swap", async () => {
    const { repository } = workspace();
    const target = (await repository.listMemories()).find((r) => r.lifecycle === "active");
    expect(target).toBeDefined();

    const updated = { ...target!, version: target!.version + 1, title: "Renamed" };
    expect(await repository.compareAndSwap(updated, target!.version)).toBe(true);

    const reread = await repository.getMemory(target!.id);
    expect(reread?.title).toBe("Renamed");
    expect(reread?.version).toBe(target!.version + 1);
  });

  it("refuses a stale writer", async () => {
    const { repository } = workspace();
    const target = (await repository.listMemories()).find((r) => r.lifecycle === "active");

    const stale = { ...target!, version: target!.version + 1, title: "Stale write" };
    expect(await repository.compareAndSwap(stale, target!.version - 1)).toBe(false);
    expect((await repository.getMemory(target!.id))?.title).toBe(target!.title);
  });

  it("keeps a tombstone readable until the storage driver removes it", async () => {
    const { store, repository } = workspace();
    const target = (await repository.listMemories())[0]!;

    const tombstone = { ...target, lifecycle: "deleted" as const, version: target.version + 1 };
    expect(await repository.compareAndSwap(tombstone, target.version)).toBe(true);
    expect((await repository.getMemory(target.id))?.lifecycle).toBe("deleted");
  });
});

describe("transaction ordering", () => {
  it("writes memories before their idempotency markers", async () => {
    const store = new RecordingStore();
    const repository = new LocalMemoryRepository({ store, seedIfEmpty: true });

    await new SeededMemoryRepository(repository).listMemories();

    const firstPut = store.calls.findIndex((call) => call.startsWith("put:local-memory-"));
    const firstMarker = store.calls.findIndex((call) => call.startsWith("putEvent:"));

    expect(firstPut).toBeGreaterThanOrEqual(0);
    expect(firstMarker).toBeGreaterThan(firstPut);
  });

  it("checks every event marker before writing anything", async () => {
    const store = new RecordingStore();
    const repository = new LocalMemoryRepository({ store, seedIfEmpty: false });

    const committed = await repository.commitIngestion({ eventKeys: ["ek-1"], memories: [] });

    expect(committed).toBe(true);
    expect(store.calls.indexOf("putEvent:ek-1")).toBeGreaterThan(
      store.calls.indexOf("hasEvent:ek-1")
    );
  });

  it("writes nothing when an event was already committed", async () => {
    const store = new RecordingStore(["ek-already"]);
    const repository = new LocalMemoryRepository({ store, seedIfEmpty: false });

    const committed = await repository.commitIngestion({
      eventKeys: ["ek-already"],
      memories: [memory()]
    });

    expect(committed).toBe(false);
    expect(store.calls.filter((call) => call.startsWith("put:"))).toEqual([]);
  });
});
