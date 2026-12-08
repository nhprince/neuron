import type { MemoryItem } from "@neuron/contracts";
import { MemoryManagementService, type MemoryRepository } from "@neuron/memory-core";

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
    content:
      "For technical topics, the user prefers clear explanations that include the reasoning behind a decision and a practical example.",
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
    content:
      "The user builds web applications with TypeScript and React, and prefers keeping frontend and backend contracts strongly typed.",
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
    content:
      "NEURON aims to preserve useful context independently of any single AI assistant. The product organizes personal knowledge and project context, then makes relevant information available through supported and authorized integrations.",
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
    content:
      "The current architecture uses standard PostgreSQL with Drizzle ORM. The API is built with Hono and must remain portable across the Cloudflare Workers and Node.js runtimes.",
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
    content:
      "The product keeps its own warm-neutral visual identity with yellow as a deliberate signature accent. The Stitch export is retained for screen coverage and interaction references rather than copied as the product's visual source.",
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
    content:
      "A user-controlled recovery key and a memorable passphrase are both candidates. The trade-off between recovery usability and offline guessing resistance still needs review before implementation.",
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
    id: "demo-neuron-008",
    kind: "feature",
    scope: { type: "project", projectId: "neuron" },
    title: "Review and correction are first-class memory workflows",
    content:
      "Users can inspect source context, correct a memory, approve a proposal, explicitly confirm a fact, archive an item, and create a deletion tombstone.",
    tags: ["feature", "memory-library", "lifecycle"],
    sourceRefs: ["demo-source-neuron-006"],
    epistemicStatus: "explicit",
    confidence: 0.98,
    sensitivity: "public",
    lifecycle: "active",
    createdAt: "2026-12-01T09:10:00.000Z",
    updatedAt: "2026-12-03T05:45:00.000Z",
    version: 1
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-009",
    kind: "technology",
    scope: { type: "project", projectId: "neuron" },
    title: "TypeScript monorepo with React, Hono, and Drizzle",
    content:
      "The workspace uses pnpm and TypeScript. The web interface is React with Vite, the API is Hono, shared contracts use Zod, and PostgreSQL access is defined through Drizzle ORM.",
    tags: ["typescript", "react", "vite", "hono", "drizzle"],
    sourceRefs: ["demo-source-neuron-007"],
    epistemicStatus: "explicit",
    confidence: 0.99,
    sensitivity: "public",
    lifecycle: "active",
    createdAt: "2026-11-27T11:30:00.000Z",
    updatedAt: "2026-12-02T13:15:00.000Z",
    version: 2
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-010",
    kind: "constraint",
    scope: { type: "project", projectId: "neuron" },
    title: "Managed cloud storage must not receive plaintext memory",
    content:
      "The intended encrypted-vault model requires plaintext extraction, indexing, and retrieval to remain inside a trusted user-controlled client. A hosted service should store ciphertext and minimized synchronization metadata only.",
    tags: ["security", "privacy", "constraint"],
    sourceRefs: ["demo-source-neuron-008"],
    epistemicStatus: "explicit",
    confidence: 0.99,
    sensitivity: "public",
    lifecycle: "active",
    createdAt: "2026-11-25T12:10:00.000Z",
    updatedAt: "2026-12-03T05:55:00.000Z",
    version: 1
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-011",
    kind: "status",
    scope: { type: "project", projectId: "neuron" },
    title: "Memory domain operations and frontend foundation are implemented",
    content:
      "The React workspace shell and Memory Library preview are in place. Memory ingestion and management domain services are tested. Durable encrypted storage, authentication, provider adapters, and cloud sync are still pending.",
    tags: ["status", "implementation", "mvp"],
    sourceRefs: ["demo-source-neuron-009"],
    epistemicStatus: "explicit",
    confidence: 1,
    sensitivity: "public",
    lifecycle: "active",
    createdAt: "2026-12-03T06:00:00.000Z",
    updatedAt: "2026-12-03T06:00:00.000Z",
    version: 1
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-012",
    kind: "milestone",
    scope: { type: "project", projectId: "neuron" },
    title: "Core memory ingestion and retrieval contracts established",
    content:
      "Versioned Zod memory contracts, source-evidence validation, idempotent ingestion, project dossier assembly, lexical retrieval, and context packing are covered by automated tests.",
    tags: ["milestone", "memory-core", "tests"],
    sourceRefs: ["demo-source-neuron-010"],
    epistemicStatus: "explicit",
    confidence: 1,
    sensitivity: "public",
    lifecycle: "active",
    createdAt: "2026-11-30T09:00:00.000Z",
    updatedAt: "2026-12-02T16:20:00.000Z",
    version: 1
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-013",
    kind: "risk",
    scope: { type: "project", projectId: "neuron" },
    title: "Browser-origin compromise can expose an unlocked vault",
    content:
      "Encryption at rest does not protect plaintext from hostile same-origin scripts while a vault is unlocked. Content Security Policy, dependency discipline, safe rendering, and an eventual trusted companion require careful review.",
    tags: ["risk", "xss", "browser-security"],
    sourceRefs: ["demo-source-neuron-011"],
    epistemicStatus: "explicit",
    confidence: 0.96,
    sensitivity: "public",
    lifecycle: "active",
    createdAt: "2026-12-02T10:30:00.000Z",
    updatedAt: "2026-12-03T06:10:00.000Z",
    version: 1
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-014",
    kind: "next_step",
    scope: { type: "project", projectId: "neuron" },
    title: "Review the vault key hierarchy before durable storage",
    content:
      "Agree on the threat model, key derivation and wrapping approach, recovery ceremony, device enrollment and revocation, key rotation, and metadata visibility before implementing the encrypted local repository.",
    tags: ["next-step", "security", "local-vault"],
    sourceRefs: ["demo-source-neuron-012"],
    epistemicStatus: "explicit",
    confidence: 1,
    sensitivity: "public",
    lifecycle: "active",
    createdAt: "2026-12-03T06:15:00.000Z",
    updatedAt: "2026-12-03T06:15:00.000Z",
    version: 1
  },
  {
    schemaVersion: 1,
    id: "demo-neuron-015",
    kind: "open_question",
    scope: { type: "project", projectId: "neuron" },
    title: "Which supported assistant should be the first capture integration?",
    content:
      "The first provider should be selected based on documented access to conversation events, permission clarity, reliable retrieval support, and a testable user journey.",
    tags: ["open-question", "integration", "provider"],
    sourceRefs: ["demo-source-neuron-013"],
    epistemicStatus: "explicit",
    confidence: 0.95,
    sensitivity: "public",
    lifecycle: "active",
    createdAt: "2026-12-03T06:30:00.000Z",
    updatedAt: "2026-12-03T06:30:00.000Z",
    version: 1
  },
  {
    schemaVersion: 1,
    id: "demo-archive-007",
    kind: "temporary_context",
    scope: { type: "project", projectId: "neuron" },
    title: "Temporary dashboard color experiment",
    content:
      "An early green-accent experiment was considered during the first dashboard scaffold. It was superseded by the approved yellow-accent design system.",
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

/** Returns isolated copies of the synthetic records for dossier previews and tests. */
export function getMemoryPreviewRecords(): MemoryItem[] {
  return structuredClone(DEMO_MEMORIES);
}
