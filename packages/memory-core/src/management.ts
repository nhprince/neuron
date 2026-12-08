import {
  memoryItemSchema,
  type MemoryItem,
  type MemoryKind,
  type MemoryLifecycle
} from "@neuron/contracts";

/**
 * Persistence port for user-facing memory management.
 *
 * Adapters must implement compareAndSwap atomically. The encrypted local
 * repository and any future sync-backed repository can share this contract.
 */
export interface MemoryRepository {
  listMemories(): Promise<MemoryItem[]>;
  getMemory(id: string): Promise<MemoryItem | null>;
  compareAndSwap(updated: MemoryItem, expectedVersion: number): Promise<boolean>;
}

export interface MemoryListOptions {
  lifecycle?: MemoryLifecycle[];
  kinds?: MemoryKind[];
  projectId?: string;
  includeDeleted?: boolean;
  limit?: number;
}

export interface MemorySearchOptions extends MemoryListOptions {}

export type MemoryEditableFields = Pick<MemoryItem, "title" | "content" | "tags">;

const LIFECYCLE_TRANSITIONS: Record<MemoryLifecycle, readonly MemoryLifecycle[]> = {
  candidate: ["active", "archived", "deleted"],
  active: ["stale", "archived", "superseded", "deleted"],
  stale: ["active", "archived", "superseded", "deleted"],
  archived: ["active", "deleted"],
  superseded: ["deleted"],
  deleted: []
};

export class MemoryNotFoundError extends Error {
  constructor(id: string) {
    super(`Memory "${id}" was not found.`);
    this.name = "MemoryNotFoundError";
  }
}

export class MemoryConflictError extends Error {
  constructor(id: string) {
    super(`Memory "${id}" changed while this operation was in progress. Reload it and try again.`);
    this.name = "MemoryConflictError";
  }
}

export class MemoryLifecycleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MemoryLifecycleError";
  }
}

function includesProject(memory: MemoryItem, projectId?: string): boolean {
  if (!projectId || memory.scope.type === "global") return true;
  return memory.scope.projectId === projectId;
}

function filterMemories(memories: MemoryItem[], options: MemoryListOptions): MemoryItem[] {
  return memories
    .filter((memory) => options.includeDeleted || memory.lifecycle !== "deleted")
    .filter((memory) => !options.lifecycle || options.lifecycle.includes(memory.lifecycle))
    .filter((memory) => !options.kinds || options.kinds.includes(memory.kind))
    .filter((memory) => includesProject(memory, options.projectId))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, options.limit ?? 100);
}

function tokenize(value: string): string[] {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((part) => part.length > 1);
}

/**
 * Search the user's library, including candidates and archived memories.
 * This is deliberately separate from rankMemories(), which only returns
 * context-eligible active/stale records for assistant retrieval.
 */
export function searchMemoryLibrary(
  query: string,
  memories: MemoryItem[],
  options: MemorySearchOptions = {}
): MemoryItem[] {
  const filtered = filterMemories(memories, options);
  const queryTokens = tokenize(query);

  if (queryTokens.length === 0) return filtered;

  return filtered
    .map((memory) => {
      const title = new Set(tokenize(memory.title));
      const content = new Set(tokenize(memory.content));
      const tags = new Set(memory.tags.flatMap(tokenize));
      let score = 0;

      for (const token of queryTokens) {
        if (title.has(token)) score += 5;
        if (content.has(token)) score += 2;
        if (tags.has(token)) score += 4;
      }

      const normalizedQuery = query.normalize("NFKC").toLocaleLowerCase().trim();
      if (
        normalizedQuery.length > 2 &&
        memory.title.toLocaleLowerCase().includes(normalizedQuery)
      ) {
        score += 7;
      }

      return { memory, score };
    })
    .filter((result) => result.score > 0)
    .sort(
      (a, b) => b.score - a.score || Date.parse(b.memory.updatedAt) - Date.parse(a.memory.updatedAt)
    )
    .slice(0, options.limit ?? 100)
    .map((result) => result.memory);
}

export class MemoryManagementService {
  constructor(
    private readonly repository: MemoryRepository,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async listMemories(options: MemoryListOptions = {}): Promise<MemoryItem[]> {
    return filterMemories(await this.repository.listMemories(), options);
  }

  async searchMemories(query: string, options: MemorySearchOptions = {}): Promise<MemoryItem[]> {
    return searchMemoryLibrary(query, await this.repository.listMemories(), options);
  }

  async getMemory(id: string): Promise<MemoryItem | null> {
    const memory = await this.repository.getMemory(id);
    return memory?.lifecycle === "deleted" ? null : memory;
  }

  async updateMemory(
    id: string,
    expectedVersion: number,
    changes: Partial<MemoryEditableFields>
  ): Promise<MemoryItem> {
    return this.mutate(id, expectedVersion, (current) => {
      if (current.lifecycle === "superseded") {
        throw new MemoryLifecycleError("Superseded memories are read-only.");
      }

      const updated = memoryItemSchema.parse({
        ...current,
        ...changes,
        title: changes.title?.trim() ?? current.title,
        content: changes.content?.trim() ?? current.content,
        tags: changes.tags
          ? [...new Set(changes.tags.map((tag) => tag.trim()).filter(Boolean))]
          : current.tags,
        updatedAt: this.clock().toISOString(),
        version: current.version + 1
      });

      return updated;
    });
  }

  /** Approve a proposed memory without converting an inference into a confirmed fact. */
  async approveMemory(id: string, expectedVersion: number): Promise<MemoryItem> {
    return this.transitionLifecycle(id, expectedVersion, "active", ["candidate"]);
  }

  /** Explicit user confirmation records stronger epistemic status and activates a proposal. */
  async confirmMemory(id: string, expectedVersion: number): Promise<MemoryItem> {
    return this.mutate(id, expectedVersion, (current) => {
      if (current.epistemicStatus === "retracted") {
        throw new MemoryLifecycleError("A retracted memory cannot be confirmed.");
      }
      if (current.lifecycle === "archived" || current.lifecycle === "superseded") {
        throw new MemoryLifecycleError("Restore this memory before confirming it.");
      }

      return memoryItemSchema.parse({
        ...current,
        epistemicStatus: "confirmed",
        lifecycle:
          current.lifecycle === "candidate" || current.lifecycle === "stale"
            ? "active"
            : current.lifecycle,
        updatedAt: this.clock().toISOString(),
        version: current.version + 1
      });
    });
  }

  async archiveMemory(id: string, expectedVersion: number): Promise<MemoryItem> {
    return this.transitionLifecycle(id, expectedVersion, "archived", [
      "candidate",
      "active",
      "stale"
    ]);
  }

  async restoreMemory(id: string, expectedVersion: number): Promise<MemoryItem> {
    return this.transitionLifecycle(id, expectedVersion, "active", ["archived"]);
  }

  /**
   * Deletion is a tombstone transition, not physical removal. Durable adapters
   * must retain enough authenticated metadata to propagate deletion during sync.
   */
  async deleteMemory(id: string, expectedVersion: number): Promise<MemoryItem> {
    return this.transitionLifecycle(id, expectedVersion, "deleted", [
      "candidate",
      "active",
      "stale",
      "archived",
      "superseded"
    ]);
  }

  private async transitionLifecycle(
    id: string,
    expectedVersion: number,
    target: MemoryLifecycle,
    allowedCurrent: MemoryLifecycle[]
  ): Promise<MemoryItem> {
    return this.mutate(id, expectedVersion, (current) => {
      if (!allowedCurrent.includes(current.lifecycle)) {
        throw new MemoryLifecycleError(
          `Cannot move a memory from "${current.lifecycle}" to "${target}".`
        );
      }

      if (!LIFECYCLE_TRANSITIONS[current.lifecycle].includes(target)) {
        throw new MemoryLifecycleError(
          `The lifecycle transition "${current.lifecycle}" → "${target}" is not allowed.`
        );
      }

      return memoryItemSchema.parse({
        ...current,
        lifecycle: target,
        updatedAt: this.clock().toISOString(),
        version: current.version + 1
      });
    });
  }

  private async mutate(
    id: string,
    expectedVersion: number,
    update: (current: MemoryItem) => MemoryItem
  ): Promise<MemoryItem> {
    const current = await this.repository.getMemory(id);
    if (!current) throw new MemoryNotFoundError(id);
    if (current.lifecycle === "deleted") {
      throw new MemoryLifecycleError("Deleted memories cannot be changed.");
    }
    if (current.version !== expectedVersion) throw new MemoryConflictError(id);

    const next = update(current);
    const committed = await this.repository.compareAndSwap(next, expectedVersion);
    if (!committed) throw new MemoryConflictError(id);

    return next;
  }
}
