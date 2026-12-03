import { describe, expect, it } from "vitest";
import type { MemoryItem } from "@neuron/contracts";
import {
  MemoryConflictError,
  MemoryLifecycleError,
  MemoryManagementService,
  MemoryNotFoundError,
  type MemoryRepository
} from "./management";

class TestMemoryRepository implements MemoryRepository {
  private readonly records = new Map<string, MemoryItem>();

  constructor(items: MemoryItem[]) {
    for (const item of items) this.records.set(item.id, item);
  }

  async listMemories(): Promise<MemoryItem[]> {
    return [...this.records.values()];
  }

  async getMemory(id: string): Promise<MemoryItem | null> {
    return this.records.get(id) ?? null;
  }

  async compareAndSwap(updated: MemoryItem, expectedVersion: number): Promise<boolean> {
    const current = this.records.get(updated.id);
    if (!current || current.version !== expectedVersion) return false;
    this.records.set(updated.id, updated);
    return true;
  }
}

function memory(overrides: Partial<MemoryItem> = {}): MemoryItem {
  return {
    schemaVersion: 1,
    id: "memory-1",
    kind: "architecture",
    scope: { type: "project", projectId: "neuron" },
    title: "API architecture",
    content: "The API uses Hono and PostgreSQL.",
    tags: ["api", "typescript"],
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

function createService(items: MemoryItem[] = [memory()]) {
  const repository = new TestMemoryRepository(items);
  const service = new MemoryManagementService(
    repository,
    () => new Date("2026-12-03T01:00:00.000Z")
  );
  return { repository, service };
}

describe("MemoryManagementService", () => {
  it("edits user-facing fields while preserving provenance and incrementing the version", async () => {
    const { service } = createService();
    const updated = await service.updateMemory("memory-1", 1, {
      title: "Updated API architecture",
      content: "The API uses Hono with PostgreSQL.",
      tags: ["api", "backend", "backend"]
    });

    expect(updated.title).toBe("Updated API architecture");
    expect(updated.tags).toEqual(["api", "backend", "backend"]);
    expect(updated.sourceRefs).toEqual(["source-1"]);
    expect(updated.scope).toEqual({ type: "project", projectId: "neuron" });
    expect(updated.version).toBe(2);
    expect(updated.updatedAt).toBe("2026-12-03T01:00:00.000Z");
  });

  it("rejects empty titles after normalization", async () => {
    const { service } = createService();
    await expect(service.updateMemory("memory-1", 1, { title: "   " })).rejects.toThrow();
  });

  it("approves a candidate without changing inferred epistemic status", async () => {
    const { service } = createService([
      memory({ lifecycle: "candidate", epistemicStatus: "inferred" })
    ]);

    const approved = await service.approveMemory("memory-1", 1);

    expect(approved.lifecycle).toBe("active");
    expect(approved.epistemicStatus).toBe("inferred");
    expect(approved.version).toBe(2);
  });

  it("marks an explicitly confirmed memory as confirmed and active", async () => {
    const { service } = createService([
      memory({ lifecycle: "candidate", epistemicStatus: "inferred" })
    ]);

    const confirmed = await service.confirmMemory("memory-1", 1);

    expect(confirmed.lifecycle).toBe("active");
    expect(confirmed.epistemicStatus).toBe("confirmed");
  });

  it("archives and restores a memory through valid lifecycle transitions", async () => {
    const { service } = createService();
    const archived = await service.archiveMemory("memory-1", 1);
    const restored = await service.restoreMemory("memory-1", archived.version);

    expect(archived.lifecycle).toBe("archived");
    expect(restored.lifecycle).toBe("active");
    expect(restored.version).toBe(3);
  });

  it("creates a deletion tombstone instead of physically removing the record", async () => {
    const { service, repository } = createService();
    const deleted = await service.deleteMemory("memory-1", 1);

    expect(deleted.lifecycle).toBe("deleted");
    expect(await repository.getMemory("memory-1")).toEqual(deleted);
    expect(await service.getMemory("memory-1")).toBeNull();
    expect(await service.listMemories()).toHaveLength(0);
  });

  it("does not allow invalid transitions or changes to deleted memories", async () => {
    const { service } = createService();
    await expect(service.approveMemory("memory-1", 1)).rejects.toBeInstanceOf(MemoryLifecycleError);

    const deleted = await service.deleteMemory("memory-1", 1);
    await expect(service.updateMemory("memory-1", deleted.version, { title: "Revive" }))
      .rejects.toBeInstanceOf(MemoryLifecycleError);
  });

  it("uses optimistic concurrency to reject stale edits", async () => {
    const { service } = createService();
    await service.updateMemory("memory-1", 1, { title: "First edit" });

    await expect(service.updateMemory("memory-1", 1, { title: "Stale edit" }))
      .rejects.toBeInstanceOf(MemoryConflictError);
  });

  it("returns not-found for an unknown memory", async () => {
    const { service } = createService();
    await expect(service.archiveMemory("missing", 1))
      .rejects.toBeInstanceOf(MemoryNotFoundError);
  });

  it("searches candidates and archived memories while excluding deleted records by default", async () => {
    const { service } = createService([
      memory({ id: "active" }),
      memory({ id: "candidate", lifecycle: "candidate", title: "Hono routing proposal" }),
      memory({ id: "archived", lifecycle: "archived", title: "Old Hono notes" }),
      memory({ id: "deleted", lifecycle: "deleted", title: "Hono removed detail" })
    ]);

    const results = await service.searchMemories("Hono");
    expect(results.map((item) => item.id)).toEqual(["candidate", "archived", "active"]);
    const withDeleted = await service.searchMemories("Hono", { includeDeleted: true });
    expect(withDeleted.map((item) => item.id)).toContain("deleted");
  });
});
