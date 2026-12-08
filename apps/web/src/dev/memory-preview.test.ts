import { describe, expect, it } from "vitest";
import { createMemoryPreviewService, getMemoryPreviewRecords } from "./memory-preview";
import { buildProjectDossier } from "@neuron/memory-core";

describe("memory development preview", () => {
  it("provides clearly synthetic memory examples across lifecycle states", async () => {
    const service = createMemoryPreviewService();
    const all = await service.listMemories();

    expect(all).toHaveLength(15);
    expect(all.some((item) => item.lifecycle === "candidate")).toBe(true);
    expect(all.some((item) => item.lifecycle === "archived")).toBe(true);
    expect(
      all.every((item) => item.sourceRefs.every((source) => source.startsWith("demo-source-")))
    ).toBe(true);
  });

  it("searches by memory title and content", async () => {
    const service = createMemoryPreviewService();
    const results = await service.searchMemories("PostgreSQL");

    const ids = results.map((item) => item.id);
    expect(ids).toContain("demo-neuron-004");
    expect(ids).toContain("demo-neuron-009");
  });

  it("runs memory management operations against the preview repository", async () => {
    const service = createMemoryPreviewService();
    const before = await service.getMemory("demo-neuron-004");
    expect(before).not.toBeNull();

    const updated = await service.updateMemory("demo-neuron-004", before!.version, {
      title: "PostgreSQL is the canonical database"
    });

    expect(updated.version).toBe(before!.version + 1);
    expect((await service.getMemory("demo-neuron-004"))?.title).toBe(
      "PostgreSQL is the canonical database"
    );
  });

  it("creates an in-session tombstone for deletion", async () => {
    const service = createMemoryPreviewService();
    const before = await service.getMemory("demo-neuron-004");
    expect(before).not.toBeNull();

    const deleted = await service.deleteMemory("demo-neuron-004", before!.version);

    expect(deleted.lifecycle).toBe("deleted");
    expect(await service.getMemory("demo-neuron-004")).toBeNull();
  });
});

describe("project dossier preview records", () => {
  it("populate the key dossier sections from source-grounded demo records", () => {
    const dossier = buildProjectDossier("neuron", getMemoryPreviewRecords());

    expect(dossier.sourceMemoryCount).toBeGreaterThanOrEqual(10);
    expect(dossier.overview.length).toBeGreaterThan(0);
    expect(dossier.features.length).toBeGreaterThan(0);
    expect(dossier.architecture.length).toBeGreaterThan(0);
    expect(dossier.technologies.length).toBeGreaterThan(0);
    expect(dossier.decisions.length).toBeGreaterThan(0);
    expect(dossier.constraints.length).toBeGreaterThan(0);
    expect(dossier.currentStatus.length).toBeGreaterThan(0);
    expect(dossier.milestones.length).toBeGreaterThan(0);
    expect(dossier.risks.length).toBeGreaterThan(0);
    expect(dossier.openQuestions.length).toBeGreaterThan(0);
    expect(dossier.nextSteps.length).toBeGreaterThan(0);
  });

  it("keeps candidate and archived records out of the active dossier", () => {
    const dossier = buildProjectDossier("neuron", getMemoryPreviewRecords());
    const ids = [
      ...dossier.overview,
      ...dossier.features,
      ...dossier.architecture,
      ...dossier.technologies,
      ...dossier.decisions,
      ...dossier.constraints,
      ...dossier.currentStatus,
      ...dossier.milestones,
      ...dossier.risks,
      ...dossier.openQuestions,
      ...dossier.nextSteps
    ].map((item) => item.id);

    expect(ids).not.toContain("demo-neuron-006");
    expect(ids).not.toContain("demo-archive-007");
  });
});
