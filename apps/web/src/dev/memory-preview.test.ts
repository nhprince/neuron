import { describe, expect, it } from "vitest";
import { createMemoryPreviewService } from "./memory-preview";

describe("memory development preview", () => {
  it("provides clearly synthetic memory examples across lifecycle states", async () => {
    const service = createMemoryPreviewService();
    const all = await service.listMemories();

    expect(all).toHaveLength(7);
    expect(all.some((item) => item.lifecycle === "candidate")).toBe(true);
    expect(all.some((item) => item.lifecycle === "archived")).toBe(true);
    expect(all.every((item) => item.sourceRefs.every((source) => source.startsWith("demo-source-")))).toBe(true);
  });

  it("searches by memory title and content", async () => {
    const service = createMemoryPreviewService();
    const results = await service.searchMemories("PostgreSQL");

    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe("demo-neuron-004");
  });

  it("runs memory management operations against the preview repository", async () => {
    const service = createMemoryPreviewService();
    const before = await service.getMemory("demo-neuron-004");
    expect(before).not.toBeNull();

    const updated = await service.updateMemory("demo-neuron-004", before!.version, {
      title: "PostgreSQL is the canonical database"
    });

    expect(updated.version).toBe(before!.version + 1);
    expect((await service.getMemory("demo-neuron-004"))?.title)
      .toBe("PostgreSQL is the canonical database");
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
