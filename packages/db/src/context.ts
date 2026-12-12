import {
  cloudContextRequestSchema,
  type CloudContextRequest,
  type CloudContextResult,
  type RecentSourceContext
} from "@neuron/contracts";
import { buildContextPacket, buildProjectDossier, estimateTokens } from "@neuron/memory-core";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import type { CloudDatabase } from "./ingestion.js";
import { listCloudMemories } from "./memory-reader.js";
import {
  contextDeliveries,
  conversationProjects,
  conversations,
  projects,
  sourceMessages
} from "./schema.js";

export interface CloudContextServiceOptions {
  idFactory(kind: "context_delivery"): string;
  clock(): Date;
}

export class CloudProjectNotFoundError extends Error {
  constructor() {
    super("Project not found");
    this.name = "CloudProjectNotFoundError";
  }
}

const CREDENTIAL_SHAPED_SOURCE =
  /\b(?:recovery (?:phrase|secret)|mnemonic|private key|secret key|api[ _-]?key|access token|password|credential)\b/i;

export class CloudContextService {
  constructor(
    private readonly db: CloudDatabase,
    private readonly options: CloudContextServiceOptions
  ) {}

  async buildContext(
    accountId: string,
    connectorId: string,
    request: CloudContextRequest,
    options: { excludeSourceMessageIds?: string[] } = {}
  ): Promise<CloudContextResult> {
    const input = cloudContextRequestSchema.parse(request);
    if (input.projectId) await this.assertProjectExists(accountId, input.projectId);
    const now = this.options.clock();
    const requestedAt = now.toISOString();
    const requestId = this.options.idFactory("context_delivery");
    const includeRecentSources = Boolean(
      input.includeRecentSources &&
      input.projectId &&
      input.allowedSensitivities.includes("personal")
    );
    const memoryTokenBudget = includeRecentSources
      ? Math.max(1, Math.floor(input.maxTokens * 0.75))
      : input.maxTokens;
    const memories = await listCloudMemories(this.db, accountId);
    const packet = buildContextPacket(
      {
        ...input,
        requestId,
        integrationId: connectorId,
        requestedAt,
        maxTokens: memoryTokenBudget
      },
      memories
    );

    const recentCandidates = includeRecentSources
      ? await this.recentProjectSources(accountId, input.projectId as string)
      : [];
    const recentSources: RecentSourceContext[] = [];
    const excludedSources = new Set(options.excludeSourceMessageIds ?? []);
    let recentTokens = 0;
    let omittedSources = 0;
    for (const candidate of recentCandidates) {
      if (excludedSources.has(candidate.sourceMessageId)) {
        omittedSources += 1;
        continue;
      }
      const cost = estimateTokens(candidate.content);
      const remaining = input.maxTokens - packet.estimatedTokens - recentTokens;
      if (recentSources.length >= 5 || cost > remaining) {
        omittedSources += 1;
        continue;
      }
      recentSources.push(candidate);
      recentTokens += cost;
    }
    recentSources.reverse();
    const estimatedTokens = packet.estimatedTokens + recentTokens;

    await this.db.insert(contextDeliveries).values({
      id: requestId,
      accountId,
      connectorId,
      projectId: input.projectId ?? null,
      query: input.query,
      allowedSensitivities: input.allowedSensitivities,
      includeInferred: input.includeInferred,
      includeRecentSources,
      maxTokens: input.maxTokens,
      maxItems: input.maxItems,
      memoryIds: packet.items.map((item) => item.id),
      recentSourceIds: recentSources.map((item) => item.sourceMessageId),
      estimatedTokens,
      omittedItems: packet.omittedItems,
      omittedSources,
      createdAt: now
    });

    return {
      schemaVersion: 1,
      requestId,
      packet,
      recentSources,
      estimatedTokens,
      omittedSources
    };
  }

  async getProjectDossier(accountId: string, projectId: string) {
    const projectRows = await this.db
      .select()
      .from(projects)
      .where(and(eq(projects.accountId, accountId), eq(projects.id, projectId)))
      .limit(1);
    const project = projectRows[0];
    if (!project) return null;
    const memories = await listCloudMemories(this.db, accountId);
    return {
      schemaVersion: 1 as const,
      project: {
        id: project.id,
        name: project.name,
        repositoryUri: project.repositoryUri,
        summary: project.summary
      },
      dossier: buildProjectDossier(projectId, memories, this.options.clock().toISOString())
    };
  }

  private async assertProjectExists(accountId: string, projectId: string): Promise<void> {
    const rows = await this.db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.accountId, accountId), eq(projects.id, projectId)))
      .limit(1);
    if (rows.length === 0) throw new CloudProjectNotFoundError();
  }

  private async recentProjectSources(
    accountId: string,
    projectId: string
  ): Promise<RecentSourceContext[]> {
    const links = await this.db
      .select({ conversationId: conversationProjects.conversationId })
      .from(conversationProjects)
      .where(
        and(
          eq(conversationProjects.accountId, accountId),
          eq(conversationProjects.projectId, projectId)
        )
      );
    const linkedIds = links.map((link) => link.conversationId);
    const projectCondition = or(
      sql`${conversations.projectHint}->>'projectId' = ${projectId}`,
      ...(linkedIds.length > 0 ? [inArray(conversations.id, linkedIds)] : [])
    );
    const rows = await this.db
      .select({
        sourceMessageId: sourceMessages.id,
        conversationId: sourceMessages.conversationId,
        role: sourceMessages.role,
        content: sourceMessages.textContent,
        occurredAt: sourceMessages.occurredAt
      })
      .from(sourceMessages)
      .innerJoin(
        conversations,
        and(
          eq(sourceMessages.accountId, conversations.accountId),
          eq(sourceMessages.conversationId, conversations.id)
        )
      )
      .where(
        and(
          eq(sourceMessages.accountId, accountId),
          inArray(sourceMessages.role, ["user", "assistant"]),
          projectCondition
        )
      )
      .orderBy(desc(sourceMessages.occurredAt))
      .limit(20);

    return rows
      .filter(
        (row): row is typeof row & { role: "user" | "assistant" } =>
          (row.role === "user" || row.role === "assistant") &&
          !CREDENTIAL_SHAPED_SOURCE.test(row.content)
      )
      .map((row) => ({
        sourceMessageId: row.sourceMessageId,
        conversationId: row.conversationId,
        role: row.role,
        content: row.content,
        occurredAt: row.occurredAt.toISOString()
      }));
  }
}
