import type { CloudProjectHint } from "@neuron/contracts";
import { and, eq } from "drizzle-orm";
import type { CloudDatabase } from "./ingestion.js";
import { projects } from "./schema.js";

export class CloudProjectResolutionError extends Error {
  constructor() {
    super("Project not found");
    this.name = "CloudProjectResolutionError";
  }
}

export interface CloudProjectServiceOptions {
  idFactory(kind: "project"): string;
  clock(): Date;
}

function normalizeRepository(value: string): string {
  return value.trim().replace(/\\/g, "/").replace(/\/+$/, "");
}

function normalizeWorkspace(value: string): string {
  const normalized = normalizeRepository(value);
  return /^[a-z]:\//i.test(normalized) ? normalized.toLocaleLowerCase() : normalized;
}

function projectName(hint: CloudProjectHint): string {
  const source = hint.workspacePath ?? hint.cwd ?? hint.repositoryUri ?? "Project";
  const normalized = normalizeRepository(source);
  const name = normalized.split("/").filter(Boolean).pop() ?? "Project";
  return name.replace(/\.git$/i, "") || "Project";
}

/** Resolve strong connector project evidence before extraction or retrieval. */
export class CloudProjectService {
  constructor(
    private readonly db: CloudDatabase,
    private readonly options: CloudProjectServiceOptions
  ) {}

  async resolve(
    accountId: string,
    hint: CloudProjectHint | undefined
  ): Promise<CloudProjectHint | undefined> {
    if (!hint) return undefined;
    if (hint.projectId) {
      const rows = await this.db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.accountId, accountId), eq(projects.id, hint.projectId)))
        .limit(1);
      if (rows.length === 0) throw new CloudProjectResolutionError();
      return hint;
    }

    const workspace = hint.workspacePath ?? hint.cwd;
    const repository = hint.repositoryUri;
    const normalizedWorkspace = workspace ? normalizeWorkspace(workspace) : undefined;
    const normalizedRepository = repository ? normalizeRepository(repository) : undefined;
    const existing = await this.db.select().from(projects).where(eq(projects.accountId, accountId));
    const match = existing.find((project) => {
      const projectWorkspace = project.workspacePath
        ? normalizeWorkspace(project.workspacePath)
        : undefined;
      const projectRepository = project.repositoryUri
        ? normalizeRepository(project.repositoryUri)
        : undefined;
      return Boolean(
        (normalizedWorkspace && projectWorkspace === normalizedWorkspace) ||
        (normalizedRepository && projectRepository === normalizedRepository)
      );
    });
    if (match) return { ...hint, projectId: match.id };
    if (!workspace && !repository) return undefined;

    const now = this.options.clock();
    const projectId = this.options.idFactory("project");
    await this.db
      .insert(projects)
      .values({
        id: projectId,
        accountId,
        name: projectName(hint),
        repositoryUri: repository ?? null,
        workspacePath: workspace ?? null,
        createdAt: now,
        updatedAt: now
      })
      .onConflictDoNothing();

    // A concurrent connector may have created the same project. Re-read the
    // canonical row rather than returning an uncommitted ID.
    const canonical = (
      await this.db.select().from(projects).where(eq(projects.accountId, accountId))
    ).find((project) => {
      const projectWorkspace = project.workspacePath
        ? normalizeWorkspace(project.workspacePath)
        : undefined;
      const projectRepository = project.repositoryUri
        ? normalizeRepository(project.repositoryUri)
        : undefined;
      return Boolean(
        (normalizedWorkspace && projectWorkspace === normalizedWorkspace) ||
        (normalizedRepository && projectRepository === normalizedRepository)
      );
    });
    if (!canonical) throw new CloudProjectResolutionError();
    return { ...hint, projectId: canonical.id };
  }
}
