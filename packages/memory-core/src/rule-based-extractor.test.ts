import { describe, expect, it } from "vitest";
import type { SourceEvent } from "@neuron/contracts";
import { RuleBasedMemoryExtractor } from "./rule-based-extractor";

function event(text: string, overrides: Partial<SourceEvent> = {}): SourceEvent {
  return {
    schemaVersion: 1,
    id: "source-event-1",
    idempotencyKey: "provider:conversation:message-1",
    providerId: "test-assistant",
    integrationId: "test-connector",
    conversationId: "conversation-1",
    messageId: "message-1",
    role: "user",
    segments: [{ type: "text", text }],
    occurredAt: "2026-12-03T00:00:00.000Z",
    capturedAt: "2026-12-03T00:00:01.000Z",
    ...overrides
  };
}

function extract(text: string, overrides: Partial<SourceEvent> = {}) {
  const extractor = new RuleBasedMemoryExtractor({ projectId: "neuron" });
  return extractor.extract({
    events: [event(text, overrides)],
    existingMemories: [],
    now: "2026-12-03T00:00:02.000Z"
  });
}

describe("RuleBasedMemoryExtractor", () => {
  it("extracts nothing from text it does not understand", async () => {
    const candidates = await extract("Hello there. Nice weather today.");
    expect(candidates).toEqual([]);
  });

  it("marks statements the user made as explicit", async () => {
    // This carries a decision fact and a technology fact, both explicit.
    const candidates = await extract("We decided to keep PostgreSQL as the canonical database.");
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every((candidate) => candidate.epistemicStatus === "explicit")).toBe(true);
    expect(candidates.map((candidate) => candidate.kind)).toContain("decision");
    expect(candidates.every((candidate) => candidate.confidence >= 0.85)).toBe(true);
  });

  it("never promotes an assistant's suggestion to a fact", async () => {
    const candidates = await extract("We should use Redis for the queue.", {
      role: "assistant",
      id: "source-event-2"
    });
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.epistemicStatus).toBe("inferred");
    // Below the engine's 0.85 auto-accept threshold, so it stays a proposal.
    expect(candidates[0]?.confidence).toBeLessThan(0.85);
  });

  it("marks tool output as imported rather than explicit", async () => {
    const candidates = await extract("The migration must be applied before deploy.", {
      role: "tool",
      id: "source-event-3"
    });
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.epistemicStatus).toBe("imported");
  });

  it("does not extract from system or unknown roles at all", async () => {
    for (const role of ["system", "unknown"] as const) {
      const candidates = await extract("We decided to ship on Friday.", {
        role,
        id: `source-event-${role}`
      });
      expect(candidates).toEqual([]);
    }
  });

  it("grounds every candidate in the source event it came from", async () => {
    const candidates = await extract("The API uses Hono and PostgreSQL.", {
      id: "source-event-architecture"
    });
    expect(candidates.length).toBeGreaterThan(0);
    for (const candidate of candidates) {
      expect(candidate.sourceRefs).toEqual(["source-event-architecture"]);
      expect(candidate.content).toBe("The API uses Hono and PostgreSQL.");
    }
  });

  it("classifies credential-like content as restricted so it is never auto-accepted", async () => {
    const candidates = await extract("The recovery phrase must never be written to the database.");
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.sensitivity).toBe("restricted");
  });

  it("classifies personal-topic content as sensitive", async () => {
    const candidates = await extract("My salary must be discussed privately.");
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.sensitivity).toBe("sensitive");
  });

  it("scopes candidates to the configured project, or global when omitted", async () => {
    const scoped = await extract("The service uses Hono and PostgreSQL.");
    expect(scoped[0]?.scope).toEqual({ type: "project", projectId: "neuron" });

    const globalExtractor = new RuleBasedMemoryExtractor();
    const unscoped = await globalExtractor.extract({
      events: [event("The service uses Hono and PostgreSQL.")],
      existingMemories: [],
      now: "2026-12-03T00:00:02.000Z"
    });
    expect(unscoped[0]?.scope).toEqual({ type: "global" });
  });

  it("produces the same candidates for the same input, in the same order", async () => {
    const text = "We decided to use Zod for contracts. The API uses Hono and PostgreSQL.";
    const first = await extract(text);
    const second = await extract(text);
    expect(first).toEqual(second);
  });

  it("does not emit duplicate candidates for a repeated statement", async () => {
    const extractor = new RuleBasedMemoryExtractor({ projectId: "neuron" });
    const base = {
      providerId: "test-assistant",
      integrationId: "test-connector",
      conversationId: "conversation-1",
      role: "user" as const,
      segments: [{ type: "text" as const, text: "The API uses Hono and PostgreSQL." }],
      occurredAt: "2026-12-03T00:00:00.000Z",
      capturedAt: "2026-12-03T00:00:01.000Z"
    };
    const result = await extractor.extract({
      events: [
        { ...base, schemaVersion: 1, id: "source-a", idempotencyKey: "k-a", messageId: "m-a" },
        { ...base, schemaVersion: 1, id: "source-b", idempotencyKey: "k-b", messageId: "m-b" }
      ],
      existingMemories: [],
      now: "2026-12-03T00:00:02.000Z"
    });
    // Two events restating the same fact must not produce two entries for the
    // same kind, even though each statement carries several facts.
    const kinds = result.map((candidate) => `${candidate.kind}:${candidate.title}`);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(result.length).toBeGreaterThan(1);
  });

  it("extracts every true fact a statement carries, not just the first match", async () => {
    // This sentence is a decision *and* a technology fact; both are true.
    const candidates = await extract("We decided to use PostgreSQL for the canonical database.");
    expect(candidates.map((candidate) => candidate.kind)).toContain("decision");
    expect(candidates.map((candidate) => candidate.kind)).toContain("technology");
    expect(candidates).toHaveLength(2);
  });

  it("still emits one candidate per kind for a repeated statement", async () => {
    const candidates = await extract("The service uses PostgreSQL and Node.js.");
    const kinds = candidates.map((candidate) => candidate.kind);
    // Architecture plus two technologies: the fact is not thinned to one.
    expect(kinds).toContain("architecture");
    expect(kinds).toContain("technology");
    expect(new Set(kinds).size).toBe(kinds.length);
  });

  it("skips attachment-only events rather than inventing text", async () => {
    const extractor = new RuleBasedMemoryExtractor({ projectId: "neuron" });
    const result = await extractor.extract({
      events: [
        event("", {
          segments: [{ type: "attachment", attachmentId: "attachment-1" }]
        })
      ],
      existingMemories: [],
      now: "2026-12-03T00:00:02.000Z"
    });
    expect(result).toEqual([]);
  });

  it("respects the title length limit", async () => {
    const long = `We decided to ${"x".repeat(400)}`;
    const candidates = await extract(long);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.title.length).toBeLessThanOrEqual(240);
  });
});
