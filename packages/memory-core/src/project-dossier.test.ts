import { describe, expect, it } from "vitest";
import type { MemoryItem } from "@neuron/contracts";
import { buildProjectDossier } from "./project-dossier";

function memory(overrides: Partial<MemoryItem> = {}): MemoryItem {
  return {
    schemaVersion: 1,
    id: "memory-1",
    kind: "feature",
    scope: { type: "project", projectId: "neuron" },
    title: "Automatic project memory",
    content: "Preserve project features, architecture, decisions, and current state.",
    tags: ["project", "memory"],
    sourceRefs: ["source-1"],
    epistemicStatus: "explicit",
    confidence: 0.99,
    sensitivity: "personal",
    lifecycle: "active",
    createdAt: "2026-12-03T00:00:00.000Z",
    updatedAt: "2026-12-03T00:00:00.000Z",
    version: 1,
    ...overrides
  };
}

describe("buildProjectDossier", () => {
  it("groups project facts into detailed sections without losing source records", () => {
    const overview = memory({ id: "overview-1", kind: "project_overview" });
    const feature = memory({ id: "feature-1", kind: "feature" });
    const decision = memory({ id: "decision-1", kind: "decision" });

    const dossier = buildProjectDossier("neuron", [feature, decision, overview]);

    expect(dossier.sourceMemoryCount).toBe(3);
    expect(dossier.overview.map((item) => item.id)).toEqual(["overview-1"]);
    expect(dossier.features.map((item) => item.id)).toEqual(["feature-1"]);
    expect(dossier.decisions.map((item) => item.id)).toEqual(["decision-1"]);
    expect(dossier.features[0]?.sourceRefs).toEqual(["source-1"]);
  });

  it("honors inclusive validFrom and exclusive validUntil boundaries", () => {
    const now = "2026-12-03T12:00:00.000Z";
    const validNow = memory({ id: "valid-now", validFrom: now });
    const startsLater = memory({
      id: "starts-later",
      validFrom: "2026-12-03T12:00:00.001Z"
    });
    const endedNow = memory({ id: "ended-now", validUntil: now });

    const dossier = buildProjectDossier("neuron", [validNow, startsLater, endedNow], now);

    expect(dossier.sourceMemoryCount).toBe(1);
    expect(dossier.features.map((item) => item.id)).toEqual(["valid-now"]);
  });

  it("excludes other projects, archived memories, and expired memories", () => {
    const otherProject = memory({
      id: "other",
      scope: { type: "project", projectId: "other" }
    });
    const archived = memory({ id: "archived", lifecycle: "archived" });
    const expired = memory({ id: "expired", expiresAt: "2026-12-02T00:00:00.000Z" });

    const dossier = buildProjectDossier("neuron", [otherProject, archived, expired]);

    expect(dossier.sourceMemoryCount).toBe(0);
  });
});
