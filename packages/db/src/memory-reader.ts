import type { MemoryItem } from "@neuron/contracts";
import { and, eq } from "drizzle-orm";
import type { CloudDatabase } from "./ingestion.js";
import { memories, memoryEvidence, memoryRevisions } from "./schema.js";

/** Read current cloud revisions with their evidence; never performs a write. */
export async function listCloudMemories(
  db: CloudDatabase,
  accountId: string
): Promise<MemoryItem[]> {
  const rows = await db
    .select({ memory: memories, revision: memoryRevisions })
    .from(memories)
    .innerJoin(
      memoryRevisions,
      and(
        eq(memories.accountId, memoryRevisions.accountId),
        eq(memories.id, memoryRevisions.memoryId),
        eq(memories.currentVersion, memoryRevisions.version)
      )
    )
    .where(eq(memories.accountId, accountId));
  const evidence = await db
    .select()
    .from(memoryEvidence)
    .where(eq(memoryEvidence.accountId, accountId));

  return rows.map(({ memory, revision }) => {
    const sourceRefs = evidence
      .filter((item) => item.memoryId === memory.id && item.memoryVersion === revision.version)
      .map((item) => item.sourceMessageId);
    if (sourceRefs.length === 0) throw new Error("Cloud memory revision has no evidence");

    return {
      schemaVersion: 1,
      id: memory.id,
      kind: memory.kind,
      scope: memory.projectId
        ? { type: "project", projectId: memory.projectId }
        : { type: "global" },
      title: revision.title,
      content: revision.content,
      tags: revision.tags,
      sourceRefs,
      epistemicStatus: revision.epistemicStatus,
      confidence: revision.confidence,
      sensitivity: revision.sensitivity,
      lifecycle: revision.lifecycle,
      createdAt: memory.createdAt.toISOString(),
      updatedAt: revision.createdAt.toISOString(),
      ...(revision.validFrom ? { validFrom: revision.validFrom.toISOString() } : {}),
      ...(revision.validUntil ? { validUntil: revision.validUntil.toISOString() } : {}),
      ...(revision.expiresAt ? { expiresAt: revision.expiresAt.toISOString() } : {}),
      version: revision.version
    } satisfies MemoryItem;
  });
}
