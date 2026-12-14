import type { MemoryKind, MemoryLifecycle } from "@neuron/contracts";
import { and, desc, eq } from "drizzle-orm";
import type { CloudDatabase } from "./ingestion.js";
import { listCloudMemories } from "./memory-reader.js";
import {
  connectors,
  contextDeliveries,
  extractionJobs,
  memoryEvidence,
  projects,
  sourceMessages
} from "./schema.js";

export interface MemoryLibraryFilter {
  query?: string;
  kind?: MemoryKind;
  lifecycle?: MemoryLifecycle;
  projectId?: string;
  limit?: number;
}

export class CloudDashboardService {
  constructor(private readonly db: CloudDatabase) {}

  async overview(accountId: string) {
    const [memories, projectRows, connectorRows, jobRows, deliveryRows] = await Promise.all([
      listCloudMemories(this.db, accountId),
      this.db.select().from(projects).where(eq(projects.accountId, accountId)),
      this.db.select().from(connectors).where(eq(connectors.accountId, accountId)),
      this.db
        .select({ status: extractionJobs.status })
        .from(extractionJobs)
        .where(eq(extractionJobs.accountId, accountId)),
      this.db
        .select()
        .from(contextDeliveries)
        .where(eq(contextDeliveries.accountId, accountId))
        .orderBy(desc(contextDeliveries.createdAt))
        .limit(6)
    ]);
    const recentMemories = [...memories]
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .slice(0, 6);
    return {
      memoryCount: memories.length,
      candidateCount: memories.filter((memory) => memory.lifecycle === "candidate").length,
      projectCount: projectRows.length,
      connectorCount: connectorRows.length,
      pendingExtractionJobs: jobRows.filter(
        (job) => job.status === "pending" || job.status === "running"
      ).length,
      failedExtractionJobs: jobRows.filter((job) => job.status === "failed").length,
      recentMemories,
      recentDeliveries: deliveryRows
    };
  }

  async listProjects(accountId: string) {
    const [projectRows, memories] = await Promise.all([
      this.db.select().from(projects).where(eq(projects.accountId, accountId)),
      listCloudMemories(this.db, accountId)
    ]);
    return projectRows
      .map((project) => {
        const projectMemories = memories.filter(
          (memory) => memory.scope.type === "project" && memory.scope.projectId === project.id
        );
        const latest = projectMemories
          .map((memory) => memory.updatedAt)
          .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
        return {
          id: project.id,
          name: project.name,
          repositoryUri: project.repositoryUri,
          workspacePath: project.workspacePath,
          summary: project.summary,
          memoryCount: projectMemories.length,
          lastMemoryAt: latest ?? null
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async listMemories(accountId: string, filter: MemoryLibraryFilter) {
    const query = filter.query?.normalize("NFKC").toLocaleLowerCase().trim();
    const limit = Math.min(Math.max(filter.limit ?? 100, 1), 200);
    const memories = await listCloudMemories(this.db, accountId);
    return memories
      .filter((memory) => {
        if (filter.kind && memory.kind !== filter.kind) return false;
        if (filter.lifecycle && memory.lifecycle !== filter.lifecycle) return false;
        if (filter.projectId) {
          if (filter.projectId === "global" && memory.scope.type !== "global") return false;
          if (filter.projectId !== "global" && memory.scope.type === "global") return false;
          if (
            filter.projectId !== "global" &&
            (memory.scope.type !== "project" || memory.scope.projectId !== filter.projectId)
          ) {
            return false;
          }
        }
        if (!query) return true;
        return `${memory.title}\n${memory.content}\n${memory.tags.join(" ")}`
          .normalize("NFKC")
          .toLocaleLowerCase()
          .includes(query);
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .slice(0, limit);
  }

  async memoryEvidence(accountId: string, memoryId: string, memoryVersion: number) {
    const rows = await this.db
      .select({
        sourceMessageId: memoryEvidence.sourceMessageId,
        excerpt: memoryEvidence.excerpt,
        role: sourceMessages.role,
        content: sourceMessages.textContent,
        occurredAt: sourceMessages.occurredAt,
        conversationId: sourceMessages.conversationId,
        sourceUri: sourceMessages.sourceUri
      })
      .from(memoryEvidence)
      .innerJoin(
        sourceMessages,
        and(
          eq(memoryEvidence.accountId, sourceMessages.accountId),
          eq(memoryEvidence.sourceMessageId, sourceMessages.id)
        )
      )
      .where(
        and(
          eq(memoryEvidence.accountId, accountId),
          eq(memoryEvidence.memoryId, memoryId),
          eq(memoryEvidence.memoryVersion, memoryVersion)
        )
      );
    if (rows.length === 0) return null;
    return rows.map((row) => ({
      sourceMessageId: row.sourceMessageId,
      role: row.role,
      content: row.excerpt ?? row.content,
      occurredAt: row.occurredAt.toISOString(),
      conversationId: row.conversationId,
      sourceUri: row.sourceUri
    }));
  }

  async listContextDeliveries(accountId: string, limit = 50) {
    return this.db
      .select()
      .from(contextDeliveries)
      .where(eq(contextDeliveries.accountId, accountId))
      .orderBy(desc(contextDeliveries.createdAt))
      .limit(Math.min(Math.max(limit, 1), 100));
  }
}
