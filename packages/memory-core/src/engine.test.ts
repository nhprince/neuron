import { describe, expect, it } from "vitest";
import type { MemoryCandidateRecord, MemoryItem, SourceEvent } from "@neuron/contracts";
import { MemoryEngine, MemoryEvidenceError, sourceEventStorageKey } from "./engine";
import type { MemoryExtractor } from "./extraction";
import type { IngestionCommit, MemoryStore } from "./store";

class TestMemoryStore implements MemoryStore {
  private readonly memories = new Map<string, MemoryItem>();
  private readonly processed = new Set<string>();

  async listMemories(): Promise<MemoryItem[]> {
    return [...this.memories.values()];
  }

  async hasProcessedEvent(eventKey: string): Promise<boolean> {
    return this.processed.has(eventKey);
  }

  async commitIngestion(commit: IngestionCommit): Promise<boolean> {
    if (commit.eventKeys.some((key) => this.processed.has(key))) return false;

    for (const memory of commit.memories) this.memories.set(memory.id, memory);
    for (const key of commit.eventKeys) this.processed.add(key);
    return true;
  }
}

function event(overrides: Partial<SourceEvent> = {}): SourceEvent {
  return {
    schemaVersion: 1,
    id: "source-event-1",
    idempotencyKey: "provider:conversation:message-1",
    providerId: "test-assistant",
    integrationId: "test-connector",
    conversationId: "conversation-1",
    messageId: "message-1",
    role: "user",
    segments: [{ type: "text", text: "The project uses Hono and PostgreSQL." }],
    occurredAt: "2026-12-03T00:00:00.000Z",
    capturedAt: "2026-12-03T00:00:01.000Z",
    ...overrides
  };
}

function candidate(overrides: Partial<MemoryCandidateRecord> = {}): MemoryCandidateRecord {
  return {
    schemaVersion: 1,
    kind: "architecture",
    scope: { type: "project", projectId: "neuron" },
    title: "API architecture",
    content: "The API uses Hono and PostgreSQL.",
    tags: ["api", "architecture"],
    sourceRefs: ["source-event-1"],
    epistemicStatus: "explicit",
    confidence: 0.98,
    sensitivity: "personal",
    ...overrides
  };
}

function createExtractor(records: MemoryCandidateRecord[]): MemoryExtractor {
  return {
    async extract() {
      return records;
    }
  };
}

describe("MemoryEngine", () => {
  it("automatically accepts high-confidence explicit memories", async () => {
    const store = new TestMemoryStore();
    const engine = new MemoryEngine(store, createExtractor([candidate()]), {
      idFactory: () => "memory-1",
      clock: () => new Date("2026-12-03T00:00:02.000Z")
    });

    const result = await engine.ingest([event()]);

    expect(result.conflict).toBe(false);
    expect(result.accepted).toHaveLength(1);
    expect(result.proposed).toHaveLength(0);
    expect(result.accepted[0]?.lifecycle).toBe("active");
    expect(result.accepted[0]?.sourceRefs).toEqual(["source-event-1"]);
    expect(await store.listMemories()).toHaveLength(1);
  });

  it("keeps inferred, low-confidence, and sensitive memories as proposals", async () => {
    const store = new TestMemoryStore();
    const records = [
      candidate({ epistemicStatus: "inferred", confidence: 0.99 }),
      candidate({ title: "Sensitive note", sensitivity: "sensitive" }),
      candidate({ title: "Low confidence", confidence: 0.4 })
    ];
    const engine = new MemoryEngine(store, createExtractor(records), {
      idFactory: (() => {
        let id = 0;
        return () => `memory-${++id}`;
      })()
    });

    const result = await engine.ingest([event()]);

    expect(result.accepted).toHaveLength(0);
    expect(result.proposed).toHaveLength(3);
    expect(result.proposed.every((item) => item.lifecycle === "candidate")).toBe(true);
  });

  it("does not extract or persist duplicate source events twice", async () => {
    const store = new TestMemoryStore();
    let extractionCount = 0;
    const extractor: MemoryExtractor = {
      async extract() {
        extractionCount += 1;
        return [candidate()];
      }
    };
    const engine = new MemoryEngine(store, extractor, {
      idFactory: () => "memory-1"
    });

    await engine.ingest([event()]);
    const second = await engine.ingest([event()]);

    expect(extractionCount).toBe(1);
    expect(second.accepted).toHaveLength(0);
    expect(second.duplicateEventCount).toBe(1);
    expect(await store.listMemories()).toHaveLength(1);
  });

  it("rejects memory candidates whose evidence is outside the ingestion batch", async () => {
    const store = new TestMemoryStore();
    const engine = new MemoryEngine(
      store,
      createExtractor([candidate({ sourceRefs: ["not-in-this-batch"] })])
    );

    await expect(engine.ingest([event()])).rejects.toBeInstanceOf(MemoryEvidenceError);
    expect(await store.listMemories()).toHaveLength(0);
    expect(await store.hasProcessedEvent(sourceEventStorageKey(event()))).toBe(false);
  });

  it("rejects malformed Unicode and oversized namespaced source event keys", () => {
    expect(() =>
      sourceEventStorageKey({
        providerId: "assistant-\ud800",
        integrationId: "connector",
        idempotencyKey: "message-1"
      })
    ).toThrow(/invalid Unicode/i);

    expect(() =>
      sourceEventStorageKey({
        providerId: "assistant",
        integrationId: "connector",
        idempotencyKey: "x".repeat(4097)
      })
    ).toThrow(/size limit/i);

    expect(() =>
      sourceEventStorageKey({
        providerId: "",
        integrationId: "connector",
        idempotencyKey: "message-1"
      })
    ).toThrow(/cannot be empty/i);
  });

  it("namespaces identical provider-local idempotency keys by provider and integration", async () => {
    const committedKeys: string[] = [];
    const store: MemoryStore = {
      async listMemories() {
        return [];
      },
      async hasProcessedEvent(eventKey) {
        return committedKeys.includes(eventKey);
      },
      async commitIngestion(commit) {
        committedKeys.push(...commit.eventKeys);
        return true;
      }
    };
    const engine = new MemoryEngine(store, createExtractor([]));
    const first = event({
      id: "source-a",
      providerId: "assistant-a",
      integrationId: "connector-a",
      idempotencyKey: "message-1"
    });
    const second = event({
      id: "source-b",
      providerId: "assistant-b",
      integrationId: "connector-b",
      idempotencyKey: "message-1"
    });

    const result = await engine.ingest([first, second]);

    expect(result.duplicateEventCount).toBe(0);
    expect(result.conflict).toBe(false);
    expect(committedKeys).toEqual([sourceEventStorageKey(first), sourceEventStorageKey(second)]);
    expect(new Set(committedKeys).size).toBe(2);
  });

  it("reports a concurrent idempotency conflict without claiming records were saved", async () => {
    const store = new TestMemoryStore();
    const racingStore: MemoryStore = {
      listMemories: () => store.listMemories(),
      hasProcessedEvent: () => Promise.resolve(false),
      commitIngestion: async () => false
    };
    const engine = new MemoryEngine(racingStore, createExtractor([candidate()]), {
      idFactory: () => "memory-1"
    });

    const result = await engine.ingest([event()]);

    expect(result.conflict).toBe(true);
    expect(result.accepted).toHaveLength(0);
    expect(result.proposed).toHaveLength(0);
  });
});
