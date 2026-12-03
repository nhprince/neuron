import { describe, expect, it } from "vitest";
import type { ContextRequest, MemoryItem } from "@neuron/contracts";
import { buildContextPacket, rankMemories } from "./retrieval";

function memory(overrides: Partial<MemoryItem> = {}): MemoryItem {
  return {
    schemaVersion: 1,
    id: "memory-1",
    kind: "architecture",
    scope: { type: "project", projectId: "neuron" },
    title: "NEURON API architecture",
    content: "The API uses Hono and PostgreSQL with a portable Node runtime.",
    tags: ["api", "typescript", "architecture"],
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

const request: ContextRequest = {
  requestId: "request-1",
  integrationId: "assistant-b",
  query: "How is the NEURON API built with Hono?",
  projectId: "neuron",
  allowedSensitivities: ["public", "personal"],
  includeInferred: true,
  maxTokens: 1000,
  maxItems: 10,
  requestedAt: "2026-12-03T00:00:00.000Z"
};

describe("rankMemories", () => {
  it("ranks relevant project memory above unrelated memory", () => {
    const relevant = memory();
    const unrelated = memory({
      id: "unrelated",
      title: "Weekend recipe",
      content: "A vegetable soup recipe.",
      tags: ["cooking"],
      kind: "knowledge"
    });

    const results = rankMemories(request.query, [unrelated, relevant], {
      projectId: "neuron",
      now: "2026-12-03T00:00:00.000Z"
    });

    expect(results[0]?.item.id).toBe("memory-1");
  });
});

describe("buildContextPacket", () => {
  it("filters records outside their validFrom and validUntil windows", () => {
    const now = "2026-12-03T12:00:00.000Z";
    const validNow = memory({ id: "valid-now", validFrom: now });
    const startsLater = memory({
      id: "starts-later",
      validFrom: "2026-12-03T12:00:00.001Z"
    });
    const endedNow = memory({ id: "ended-now", validUntil: now });

    const results = rankMemories("How is the NEURON API built?", [
      startsLater,
      endedNow,
      validNow
    ], {
      projectId: "neuron",
      now
    });

    expect(results.map((result) => result.item.id)).toEqual(["valid-now"]);
  });

  it("includes matching project and global memories but excludes other projects", () => {
    const relevant = memory();
    const global = memory({
      id: "global",
      scope: { type: "global" },
      kind: "preference",
      title: "Preferred API style",
      content: "The user prefers small, portable TypeScript APIs.",
      tags: ["typescript", "preference"]
    });
    const otherProject = memory({
      id: "other-project",
      scope: { type: "project", projectId: "baksho" }
    });

    const packet = buildContextPacket(request, [relevant, global, otherProject]);

    expect(packet.items.map((item) => item.id)).toContain("memory-1");
    expect(packet.items.map((item) => item.id)).toContain("global");
    expect(packet.items.map((item) => item.id)).not.toContain("other-project");
  });

  it("excludes restricted memories by default and respects the token budget", () => {
    const restricted = memory({
      id: "restricted",
      sensitivity: "restricted",
      title: "Private detail",
      content: "This must not be shared without an explicit policy."
    });
    const ordinary = memory();

    const packet = buildContextPacket(
      { ...request, maxTokens: 1 },
      [restricted, ordinary]
    );

    expect(packet.items).toHaveLength(0);
    expect(packet.omittedItems).toBeGreaterThan(0);
  });

  it("does not include inferred memories when the request disables them", () => {
    const inferred = memory({ epistemicStatus: "inferred" });
    const packet = buildContextPacket(
      { ...request, includeInferred: false },
      [inferred]
    );

    expect(packet.items).toHaveLength(0);
  });
});
