import type { MemoryItem } from "@neuron/contracts";
import { isMemoryValidAt } from "./memory-validity.js";

export interface ProjectDossier {
  schemaVersion: 1;
  projectId: string;
  generatedAt: string;
  overview: MemoryItem[];
  features: MemoryItem[];
  architecture: MemoryItem[];
  technologies: MemoryItem[];
  decisions: MemoryItem[];
  constraints: MemoryItem[];
  currentStatus: MemoryItem[];
  milestones: MemoryItem[];
  risks: MemoryItem[];
  openQuestions: MemoryItem[];
  nextSteps: MemoryItem[];
  sourceMemoryCount: number;
}

const sectionByKind = {
  project_overview: "overview",
  feature: "features",
  architecture: "architecture",
  technology: "technologies",
  decision: "decisions",
  constraint: "constraints",
  status: "currentStatus",
  milestone: "milestones",
  risk: "risks",
  open_question: "openQuestions",
  next_step: "nextSteps"
} as const satisfies Partial<
  Record<
    MemoryItem["kind"],
    keyof Omit<ProjectDossier, "schemaVersion" | "projectId" | "generatedAt" | "sourceMemoryCount">
  >
>;

function isUsable(item: MemoryItem, now: number): boolean {
  if (item.lifecycle !== "active" && item.lifecycle !== "stale") return false;
  if (item.epistemicStatus === "retracted") return false;
  return isMemoryValidAt(item, now);
}

/**
 * Builds a view over atomic memory records. It never invents missing project
 * details and never discards the underlying records or their source references.
 */
export function buildProjectDossier(
  projectId: string,
  memories: MemoryItem[],
  generatedAt = new Date().toISOString()
): ProjectDossier {
  const now = Date.parse(generatedAt);
  const projectMemories = memories
    .filter((item) => item.scope.type === "project" && item.scope.projectId === projectId)
    .filter((item) => isUsable(item, now))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const dossier: ProjectDossier = {
    schemaVersion: 1,
    projectId,
    generatedAt,
    overview: [],
    features: [],
    architecture: [],
    technologies: [],
    decisions: [],
    constraints: [],
    currentStatus: [],
    milestones: [],
    risks: [],
    openQuestions: [],
    nextSteps: [],
    sourceMemoryCount: projectMemories.length
  };

  for (const item of projectMemories) {
    const section = sectionByKind[item.kind as keyof typeof sectionByKind];
    if (section) {
      dossier[section].push(item);
    }
  }

  return dossier;
}
