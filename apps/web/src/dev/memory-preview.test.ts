import { describe, expect, it } from "vitest";
import { createMemoryPreviewWorkspace } from "./memory-preview";
import { buildProjectDossier } from "@neuron/memory-core";
import type { MemoryItem } from "@neuron/contracts";

/**
 * The preview derives its records by ingesting a synthetic conversation through
 * the real engine and extractor, so these tests assert properties of the pipeline
 * rather than the contents of a hand-authored list.
 *
 * Each test builds its own workspace. The application shares one singleton so a
 * change made in the Memory Library is still visible on the dossier, which means
 * a test that mutates state would otherwise leak into the next one.
 */

function workspace() {
  return createMemoryPreviewWorkspace();
}

describe("memory development preview", () => {
  it("provides synthetic memory examples across lifecycle states", async () => {
    const preview = workspace();
    const all = await preview.service.listMemories();

    expect(all.length).toBeGreaterThan(10);
    expect(all.some((item) => item.lifecycle === "candidate")).toBe(true);
    expect(all.some((item) => item.lifecycle === "archived")).toBe(true);
    // Every record is grounded in a source event from the preview conversation.
    expect(
      all.every((item) => item.sourceRefs.every((source) => source.startsWith("preview-msg-")))
    ).toBe(true);
  });

  it("never activates sensitive or restricted content", async () => {
    const preview = workspace();
    const all = await preview.service.listMemories();
    const withheld = all.filter(
      (item) => item.sensitivity === "sensitive" || item.sensitivity === "restricted"
    );

    expect(withheld.length).toBeGreaterThan(0);
    expect(withheld.every((item) => item.lifecycle === "candidate")).toBe(true);
  });

  it("keeps an assistant's suggestion as a proposal rather than a fact", async () => {
    const preview = workspace();
    const all = await preview.service.listMemories();
    const fromAssistant = all.filter((item) =>
      item.sourceRefs.some((ref) => ref === "preview-msg-20")
    );

    expect(fromAssistant.length).toBeGreaterThan(0);
    for (const item of fromAssistant) {
      expect(item.epistemicStatus).toBe("inferred");
      expect(item.lifecycle).toBe("candidate");
    }
  });

  it("searches by memory title and content", async () => {
    const preview = workspace();
    const results = await preview.service.searchMemories("PostgreSQL");

    expect(results.length).toBeGreaterThan(0);
    for (const item of results) {
      const haystack = `${item.title} ${item.content}`.toLowerCase();
      expect(haystack).toContain("postgresql");
    }
  });

  it("runs memory management operations against the preview repository", async () => {
    const preview = workspace();
    const all = await preview.service.listMemories();
    const target = all.find((item) => item.lifecycle === "active");
    expect(target).toBeDefined();

    const updated = await preview.service.updateMemory(target!.id, target!.version, {
      title: "PostgreSQL is the canonical database"
    });

    expect(updated.version).toBe(target!.version + 1);
    expect((await preview.service.getMemory(target!.id))?.title).toBe(
      "PostgreSQL is the canonical database"
    );
  });

  it("creates an in-session tombstone for deletion", async () => {
    const preview = workspace();
    const all = await preview.service.listMemories();
    const target = all.find((item) => item.lifecycle === "active");
    expect(target).toBeDefined();

    const deleted = await preview.service.deleteMemory(target!.id, target!.version);

    expect(deleted.lifecycle).toBe("deleted");
    expect(await preview.service.getMemory(target!.id)).toBeNull();
  });
});

describe("project dossier preview records", () => {
  async function records(): Promise<MemoryItem[]> {
    return (await workspace().records()) as MemoryItem[];
  }

  it("populate the key dossier sections from genuinely extracted records", async () => {
    const dossier = buildProjectDossier("neuron", await records());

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

  it("keeps candidate and archived records out of the active dossier", async () => {
    const all = await records();
    const dossier = buildProjectDossier("neuron", all);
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

    const excluded = all.filter(
      (item) => item.lifecycle === "candidate" || item.lifecycle === "archived"
    );
    expect(excluded.length).toBeGreaterThan(0);
    for (const item of excluded) {
      expect(ids).not.toContain(item.id);
    }
  });
});
