import type { MemoryItem } from "@neuron/contracts";
import {
  MemoryManagementService,
  type MemoryRepository
} from "@neuron/memory-core";

/**
 * Synthetic, in-memory records for demonstrating the Memory Library UI.
 * This adapter is intentionally not persistent and must never contain user data.
 */
const DEMO_MEMORIES: MemoryItem[] = [
  {
    schemaVersion: 1,
    id: "demo-preference-001",
    kind: "preference",
    scope: { type: "global" },
    title: "Prefers practical technical explanations",
    content: "For technical topics, the user prefers clear explanations that include the reasoning behind a decision and a practical example.",
    tags: ["communication", "technical", "learning"],
    sourceRefs: ["demo-source-conversation-001"],
    epistemicStatus: "explicit",
    confidence: 0.98,
    sensitivity: "personal",
    lifecycle: "active",
    createdAt: "2026-11-25T10:15:00.000Z",
    updatedAt: "2026-12-02T15:30:00.000Z",
    version: 1
  },
  {
    schemaVersion: 1,
    id: "demo-profile-002",
    kind: "profile_fact",
    scope: { type: "global" },
    title: "Works primarily with TypeScript",
    content: "The user builds web applications with TypeScript and React, and prefers keeping frontend and backend contracts strongly typed.",
    tags: ["typescript", "react", "development"],
    sourceRefs: ["demo-source-conversation-002"],
    epistemicStatus: "confirmed",
    confidence: 1,
    sensitivity: "personal",
    lifecycle: "active",
    createdAt: "2026-11-28T08:20:00.000Z",
    updatedAt: "2026-12-01T09:10:00.000Z",
    version: 2
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-003",
    kind: "project_overview",
    scope: { type: "project", projectId: "neuron" },
    title: "NEURON is a portable memory layer for AI tools",
    content: "NEURON aims to preserve useful context independently of any single AI assistant. The product organizes personal knowledge and project context, then makes relevant information available through supported and authorized integrations.",
    tags: ["neuron", "product", "memory", "project-overview"],
    sourceRefs: ["demo-source-neuron-001"],
    epistemicStatus: "explicit",
    confidence: 0.99,
    sensitivity: "personal",
    lifecycle: "active",
    createdAt: "2026-11-20T12:00:00.000Z",
    updatedAt: "2026-12-03T05:20:00.000Z",
    version: 3
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-004",
    kind: "architecture",
    scope: { type: "project", projectId: "neuron" },
    title: "PostgreSQL remains the canonical relational database",
    content: "The current architecture uses standard PostgreSQL with Drizzle ORM. The API is built with Hono and must remain portable across the Cloudflare Workers and Node.js runtimes.",
    tags: ["postgresql", "drizzle", "hono", "architecture"],
    sourceRefs: ["demo-source-neuron-002"],
    epistemicStatus: "explicit",
    confidence: 0.99,
    sensitivity: "personal",
    lifecycle: "active",
    createdAt: "2026-11-29T14:10:00.000Z",
    updatedAt: "2026-12-02T11:45:00.000Z",
    version: 2
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-005",
    kind: "decision",
    scope: { type: "project", projectId: "neuron" },
    title: "Keep the Stitch handoff as a UX reference",
    content: "The product keeps its own warm-neutral visual identity with yellow as a deliberate signature accent. The Stitch export is retained for screen coverage and interaction references rather than copied as the product's visual source.",
    tags: ["design", "decision", "yellow", "stitch"],
    sourceRefs: ["demo-source-neuron-003"],
    epistemicStatus: "confirmed",
    confidence: 1,
    sensitivity: "public",
    lifecycle: "active",
    createdAt: "2026-12-02T08:05:00.000Z",
    updatedAt: "2026-12-03T05:10:00.000Z",
    version: 2
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-006",
    kind: "open_question",
    scope: { type: "project", projectId: "neuron" },
    title: "Choose the final recovery experience",
    content: "A user-controlled recovery key and a memorable passphrase are both candidates. The trade-off between recovery usability and offline guessing resistance still needs review before implementation.",
    tags: ["security", "recovery", "open-question"],
    sourceRefs: ["demo-source-neuron-004"],
    epistemicStatus: "inferred",
    confidence: 0.72,
    sensitivity: "personal",
    lifecycle: "candidate",
    createdAt: "2026-12-03T04:25:00.000Z",
    updatedAt: "2026-12-03T04:25:00.000Z",
    version: 1
  },
  {
    schemaVersion: 1,
    id: "demo-archive-007",
    kind: "temporary_context",
    scope: { type: "project", projectId: "neuron" },
    title: "Temporary dashboard color experiment",
    content: "An early green-accent experiment was considered during the first dashboard scaffold. It was superseded by the approved yellow-accent design system.",
    tags: ["design", "temporary", "archived"],
    sourceRefs: ["demo-source-neuron-005"],
    epistemicStatus: "imported",
    confidence: 0.9,
    sensitivity: "public",
    lifecycle: "archived",
    createdAt: "2026-11-22T13:00:00.000Z",
    updatedAt: "2026-11-30T10:00:00.000Z",
    version: 2
  }
];

class MemoryPreviewRepository implements MemoryRepository {
  private readonly records = new Map<string, MemoryItem>();

  constructor(items: MemoryItem[]) {
    for (const item of items) this.records.set(item.id, structuredClone(item));
  }

  async listMemories(): Promise<MemoryItem[]> {
    return [...this.records.values()].map((item) => structuredClone(item));
  }

  async getMemory(id: string): Promise<MemoryItem | null> {
    const item = this.records.get(id);
    return item ? structuredClone(item) : null;
  }

  async compareAndSwap(updated: MemoryItem, expectedVersion: number): Promise<boolean> {
    const current = this.records.get(updated.id);
    if (!current || current.version !== expectedVersion) return false;
    this.records.set(updated.id, structuredClone(updated));
    return true;
  }
}

export function createMemoryPreviewService(): MemoryManagementService {
  return new MemoryManagementService(new MemoryPreviewRepository(DEMO_MEMORIES));
}
