import { describe, expect, it } from "vitest";
import type { ContextRequest, MemoryItem, SourceEvent } from "@neuron/contracts";
import { MemoryEngine } from "./engine";
import { buildContextPacket, buildProjectDossier } from "./index";
import { RuleBasedMemoryExtractor } from "./rule-based-extractor";
import type { IngestionCommit, MemoryStore } from "./store";
import {
  FIXTURE_PROJECT_ID,
  fixtureRetrievalQueries,
  multiTurnProjectConversation
} from "./fixtures/multi-turn-project-conversation";

/**
 * End-to-end evaluation of the extraction, dossier and retrieval layers over a
 * synthetic multi-turn conversation.
 *
 * This is the first test that runs the engine with a real extractor rather than
 * a stub, so it asserts the properties the product promises rather than the
 * mechanics of one component: that a detailed dossier emerges from a real
 * conversation, that everything in it is grounded in a source event, that
 * sensitive and assistant-sourced claims are withheld from automatic
 * activation, and that retrieval returns a relevant, budgeted package.
 */

class InMemoryStore implements MemoryStore {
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
    if (commit.memories.some((memory) => this.memories.has(memory.id))) return false;
    for (const memory of commit.memories) this.memories.set(memory.id, memory);
    for (const key of commit.eventKeys) this.processed.add(key);
    return true;
  }
}

function ids(events: SourceEvent[]): string[] {
  return events.map((event) => event.id);
}

async function ingestFixture() {
  const store = new InMemoryStore();
  let counter = 0;
  const engine = new MemoryEngine(
    store,
    new RuleBasedMemoryExtractor({ projectId: FIXTURE_PROJECT_ID }),
    {
      idFactory: () => `lantern-memory-${++counter}`,
      clock: () => new Date("2026-12-01T10:00:00.000Z")
    }
  );

  const result = await engine.ingest(multiTurnProjectConversation);
  return { store, result };
}

describe("extraction evaluation over a synthetic multi-turn conversation", () => {
  it("extracts a detailed dossier rather than a one-line summary", async () => {
    const { store, result } = await ingestFixture();
    const dossier = buildProjectDossier(FIXTURE_PROJECT_ID, await store.listMemories());

    const sections = {
      overview: dossier.overview.length,
      architecture: dossier.architecture.length,
      technologies: dossier.technologies.length,
      decisions: dossier.decisions.length,
      constraints: dossier.constraints.length,
      currentStatus: dossier.currentStatus.length,
      milestones: dossier.milestones.length,
      risks: dossier.risks.length,
      openQuestions: dossier.openQuestions.length,
      nextSteps: dossier.nextSteps.length,
      features: dossier.features.length
    };

    // Every section the conversation discusses should be populated. This is the
    // "detailed dossier, not a one-line summary" requirement, made testable.
    for (const [section, count] of Object.entries(sections)) {
      expect(count, `dossier section "${section}" should be populated`).toBeGreaterThan(0);
    }

    // sourceMemoryCount counts memories the dossier can actually use, which is a
    // subset of everything extracted: candidates and anything withheld by policy
    // are excluded by design, so it must be smaller, never larger.
    const extracted = result.accepted.length + result.proposed.length;
    expect(dossier.sourceMemoryCount).toBeLessThanOrEqual(extracted);
    expect(dossier.sourceMemoryCount).toBeGreaterThan(0);
    expect(extracted).toBeGreaterThan(dossier.sourceMemoryCount);
    expect(sections.architecture + sections.technologies).toBeGreaterThan(3);
  });

  it("grounds every emitted memory in a source event from the same batch", async () => {
    const { store } = await ingestFixture();
    const knownIds = new Set(ids(multiTurnProjectConversation));

    for (const memory of await store.listMemories()) {
      expect(memory.sourceRefs.length).toBeGreaterThan(0);
      for (const ref of memory.sourceRefs) {
        expect(knownIds.has(ref), `sourceRef ${ref} must be an event in the batch`).toBe(true);
      }
    }
  });

  it("never auto-accepts sensitive or restricted content", async () => {
    const { store } = await ingestFixture();

    for (const memory of await store.listMemories()) {
      if (memory.sensitivity === "sensitive" || memory.sensitivity === "restricted") {
        expect(memory.lifecycle).toBe("candidate");
      }
    }

    const restricted = (await store.listMemories()).filter(
      (memory) => memory.sensitivity === "restricted"
    );
    expect(restricted.length).toBeGreaterThan(0);
    expect(restricted.every((memory) => memory.lifecycle === "candidate")).toBe(true);
  });

  it("keeps assistant-sourced suggestions as proposals, not active facts", async () => {
    const { store } = await ingestFixture();

    const assistantSourced = (await store.listMemories()).filter((memory) =>
      memory.sourceRefs.some((ref) => ref === "lantern-msg-6")
    );
    expect(assistantSourced.length).toBeGreaterThan(0);
    for (const memory of assistantSourced) {
      expect(memory.epistemicStatus).toBe("inferred");
      expect(memory.lifecycle).toBe("candidate");
    }
  });

  it("accepts explicit user statements above the confidence threshold", async () => {
    const { result } = await ingestFixture();

    expect(result.accepted.length).toBeGreaterThan(5);
    expect(result.accepted.every((memory) => memory.lifecycle === "active")).toBe(true);
    expect(result.accepted.every((memory) => memory.sensitivity !== "restricted")).toBe(true);
  });

  it("ingests the conversation idempotently", async () => {
    const store = new InMemoryStore();
    const engine = new MemoryEngine(
      store,
      new RuleBasedMemoryExtractor({ projectId: FIXTURE_PROJECT_ID }),
      { idFactory: () => `lantern-memory-${Math.random()}` }
    );

    const first = await engine.ingest(multiTurnProjectConversation);
    const before = (await store.listMemories()).length;
    const second = await engine.ingest(multiTurnProjectConversation);

    expect(second.accepted).toEqual([]);
    expect(second.proposed).toEqual([]);
    expect(second.duplicateEventCount).toBe(multiTurnProjectConversation.length);
    expect((await store.listMemories()).length).toBe(before);
    expect(first.accepted.length + first.proposed.length).toBe(before);
  });

  it("produces a retrieval package that is relevant and inside the token budget", async () => {
    const { store } = await ingestFixture();
    const memories = await store.listMemories();

    for (const query of fixtureRetrievalQueries) {
      const request: ContextRequest = {
        requestId: `request-${query}`,
        integrationId: "synthetic-connector",
        query,
        projectId: FIXTURE_PROJECT_ID,
        allowedSensitivities: ["public", "personal"],
        includeInferred: false,
        maxTokens: 900,
        maxItems: 8,
        requestedAt: "2026-12-01T11:00:00.000Z"
      };

      const packet = buildContextPacket(request, memories);

      expect(packet.items.length).toBeGreaterThan(0);
      expect(packet.estimatedTokens).toBeLessThanOrEqual(900);
      // Nothing sensitive, nothing inferred, nothing outside the project.
      for (const item of packet.items) {
        expect(item.scope).toEqual({ type: "project", projectId: FIXTURE_PROJECT_ID });
        expect(item.sensitivity === "public" || item.sensitivity === "personal").toBe(true);
        expect(item.epistemicStatus).not.toBe("inferred");
        expect(item.epistemicStatus).not.toBe("retracted");
      }
    }
  });

  it("returns fewer memories when the query is broader than the budget", async () => {
    const { store } = await ingestFixture();
    const memories = await store.listMemories();

    const narrow: ContextRequest = {
      requestId: "narrow",
      integrationId: "synthetic-connector",
      query: "retention policy open question",
      projectId: FIXTURE_PROJECT_ID,
      maxTokens: 120,
      maxItems: 3,
      requestedAt: "2026-12-01T11:00:00.000Z"
    };
    const wide: ContextRequest = { ...narrow, requestId: "wide", maxTokens: 4000, maxItems: 100 };

    const narrowPacket = buildContextPacket(narrow, memories);
    const widePacket = buildContextPacket(wide, memories);

    expect(narrowPacket.items.length).toBeLessThanOrEqual(3);
    expect(widePacket.items.length).toBeGreaterThanOrEqual(narrowPacket.items.length);
    expect(widePacket.estimatedTokens).toBeGreaterThan(narrowPacket.estimatedTokens);
  });
});
