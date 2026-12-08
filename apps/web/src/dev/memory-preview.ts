import type { MemoryItem } from "@neuron/contracts";
import {
  MemoryEngine,
  MemoryManagementService,
  RuleBasedMemoryExtractor,
  type MemoryRepository
} from "@neuron/memory-core";
import type { IngestionCommit, MemoryStore } from "@neuron/memory-core";
import { previewConversation } from "./preview-conversation";

/**
 * Development preview data, derived rather than authored.
 *
 * The records are produced by running the real MemoryEngine and the real
 * RuleBasedMemoryExtractor over a synthetic conversation. Nothing here is
 * hand-written to look plausible, so what the Memory Library and the project
 * dossier show is what the pipeline actually produces, including what it
 * withholds: an assistant's suggestion stays a proposal, and credential-shaped
 * content is classified restricted so it never activates without a human.
 *
 * The adapter is intentionally not persistent and must never hold user data.
 */

/**
 * The raw backing store, and the port the engine ingests into.
 *
 * It deliberately has no notion of seeding: seeding ingests into it, so a method
 * that waited on seeding would deadlock the very work that produces the data.
 */
class MemoryPreviewData implements MemoryStore {
  private readonly memories = new Map<string, MemoryItem>();
  private readonly processedEvents = new Set<string>();

  async listMemories(): Promise<MemoryItem[]> {
    return [...this.memories.values()];
  }

  async hasProcessedEvent(eventKey: string): Promise<boolean> {
    return this.processedEvents.has(eventKey);
  }

  async commitIngestion(commit: IngestionCommit): Promise<boolean> {
    if (commit.eventKeys.some((key) => this.processedEvents.has(key))) return false;
    if (commit.memories.some((memory) => this.memories.has(memory.id))) return false;

    for (const memory of commit.memories) this.memories.set(memory.id, memory);
    for (const key of commit.eventKeys) this.processedEvents.add(key);
    return true;
  }

  /**
   * Version-checked replacement of an already-stored record.
   *
   * commitIngestion rejects ids it has already seen, so ingestion cannot express
   * an update. This is the store's own write path for one, which is what the
   * management service's compare-and-swap needs.
   */
  replaceMemory(updated: MemoryItem, expectedVersion: number): boolean {
    const current = this.memories.get(updated.id);
    if (!current || current.version !== expectedVersion) return false;
    this.memories.set(updated.id, updated);
    return true;
  }
}

/**
 * The two repository faces over one store.
 *
 * `raw` never waits, so it is safe to use while seeding is still running.
 * `seeded` waits for seeding, so the UI and the dossier cannot observe an empty
 * store. They are separate because one object cannot both cause a dependency and
 * wait on it.
 */
function repositoryFaces(data: MemoryPreviewData): {
  raw: MemoryRepository;
  seeded: MemoryRepository;
} {
  return {
    raw: {
      async listMemories() {
        return data.listMemories();
      },
      async getMemory(id) {
        return (await data.listMemories()).find((memory) => memory.id === id) ?? null;
      },
      async compareAndSwap(updated, expectedVersion) {
        return data.replaceMemory(updated, expectedVersion);
      }
    },
    seeded: {
      async listMemories() {
        await seed();
        return data.listMemories();
      },
      async getMemory(id) {
        await seed();
        return (await data.listMemories()).find((memory) => memory.id === id) ?? null;
      },
      async compareAndSwap(updated, expectedVersion) {
        await seed();
        return data.replaceMemory(updated, expectedVersion);
      }
    }
  };
}

const data = new MemoryPreviewData();
const faces = repositoryFaces(data);
let singletonSeeded: Promise<void> | null = null;

/**
 * Ingest the synthetic conversation exactly once, then drive one real archive
 * operation through the management service. Memoised so the Memory Library, the
 * Overview and the project dossier all await the same work rather than each
 * triggering an ingestion.
 */
function seed(): Promise<void> {
  if (singletonSeeded) return singletonSeeded;

  singletonSeeded = (async () => {
    let counter = 0;
    await new MemoryEngine(data, new RuleBasedMemoryExtractor({ projectId: "neuron" }), {
      idFactory: () => `preview-memory-${++counter}`,
      clock: () => new Date("2026-12-01T10:00:00.000Z")
    }).ingest(previewConversation);

    // Archived is a real lifecycle state and the UI has a filter for it, so the
    // preview performs a genuine archive operation rather than planting a record.
    // The overview record is spared so the dossier keeps its headline section.
    const archived = (await data.listMemories())
      .filter((memory) => memory.lifecycle === "active" && memory.kind !== "project_overview")
      .sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt))[0];

    if (archived) {
      // Routed through the raw face: the seeded one waits on this very promise.
      await new MemoryManagementService(faces.raw).archiveMemory(archived.id, archived.version);
    }
  })();

  return singletonSeeded;
}

/**
 * A fresh, independently seeded workspace.
 *
 * The application uses the module-level singleton so a change made in the Memory
 * Library is still there when the user navigates to the dossier. Tests and any
 * caller that must not observe another caller's mutations should build one of
 * these instead, because the singleton accumulates state across calls.
 */
export interface MemoryPreviewWorkspace {
  service: MemoryManagementService;
  records(): Promise<MemoryItem[]>;
}

export function createMemoryPreviewWorkspace(): MemoryPreviewWorkspace {
  const freshData = new MemoryPreviewData();
  const freshFaces = repositoryFaces(freshData);
  let seeded: Promise<void> | null = null;

  const seedFresh = (): Promise<void> => {
    if (seeded) return seeded;

    seeded = (async () => {
      let counter = 0;
      await new MemoryEngine(freshData, new RuleBasedMemoryExtractor({ projectId: "neuron" }), {
        idFactory: () => `preview-memory-${++counter}`,
        clock: () => new Date("2026-12-01T10:00:00.000Z")
      }).ingest(previewConversation);

      const archived = (await freshData.listMemories())
        .filter((memory) => memory.lifecycle === "active" && memory.kind !== "project_overview")
        .sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt))[0];

      if (archived) {
        await new MemoryManagementService(freshFaces.raw).archiveMemory(
          archived.id,
          archived.version
        );
      }
    })();

    return seeded;
  };

  return {
    service: new MemoryManagementService({
      async listMemories() {
        await seedFresh();
        return freshData.listMemories();
      },
      async getMemory(id) {
        await seedFresh();
        return (await freshData.listMemories()).find((memory) => memory.id === id) ?? null;
      },
      async compareAndSwap(updated, expectedVersion) {
        await seedFresh();
        return freshData.replaceMemory(updated, expectedVersion);
      }
    }),
    async records() {
      await seedFresh();
      return freshData.listMemories();
    }
  };
}

export function createMemoryPreviewService(): MemoryManagementService {
  return new MemoryManagementService(faces.seeded);
}

/** Returns isolated copies of the derived records for dossier previews and tests. */
export async function getMemoryPreviewRecords(): Promise<MemoryItem[]> {
  await seed();
  return data.listMemories();
}
