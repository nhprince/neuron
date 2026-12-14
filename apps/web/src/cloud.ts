import type { MemoryItem } from "@neuron/contracts";
import type { ProjectDossier } from "@neuron/memory-core";

export interface CloudOverview {
  memoryCount: number;
  candidateCount: number;
  projectCount: number;
  connectorCount: number;
  pendingExtractionJobs: number;
  failedExtractionJobs: number;
  recentMemories: MemoryItem[];
  recentDeliveries: CloudDelivery[];
}

export interface CloudProject {
  id: string;
  name: string;
  repositoryUri: string | null;
  workspacePath: string | null;
  summary: string | null;
  memoryCount: number;
  lastMemoryAt: string | null;
}

export interface CloudConnector {
  id: string;
  providerId: string;
  surface: string;
  installationId: string;
  adapterVersion: string;
  captureCapability: string;
  retrievalCapability: string;
  status: "active" | "paused" | "needs_attention" | "revoked";
  lastSeenAt: string | null;
}

export interface CloudDelivery {
  id: string;
  connectorId: string;
  projectId: string | null;
  query: string;
  memoryIds: string[];
  recentSourceIds: string[];
  estimatedTokens: number;
  omittedItems: number;
  omittedSources: number;
  createdAt: string;
}

export interface CloudEvidence {
  sourceMessageId: string;
  role: string;
  content: string;
  occurredAt: string;
  conversationId: string;
  sourceUri: string | null;
}

export interface ProjectDossierResponse {
  project: { id: string; name: string; repositoryUri: string | null; summary: string | null };
  dossier: ProjectDossier;
}

export async function cloudFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: "include", ...init });
  if (response.status === 401) {
    window.location.assign(`/sign-in${window.location.search}`);
    throw new Error("Authentication required");
  }
  if (!response.ok) throw new Error(`Cloud request failed (${response.status})`);
  return (await response.json()) as T;
}

export const getOverview = () => cloudFetch<CloudOverview>("/v1/dashboard/overview");
export const getProjects = () => cloudFetch<{ projects: CloudProject[] }>("/v1/dashboard/projects");
export const getProjectDossier = (projectId: string) =>
  cloudFetch<ProjectDossierResponse>(
    `/v1/dashboard/projects/${encodeURIComponent(projectId)}/dossier`
  );
export const getMemories = (query = "") =>
  cloudFetch<{ memories: MemoryItem[] }>(`/v1/memories${query}`);
export const getMemoryEvidence = (memoryId: string, version: number) =>
  cloudFetch<{ evidence: CloudEvidence[] }>(
    `/v1/memories/${encodeURIComponent(memoryId)}/evidence?version=${version}`
  );
export const getConnectors = () => cloudFetch<{ connectors: CloudConnector[] }>("/v1/connectors");
export const getDeliveries = () =>
  cloudFetch<{ deliveries: CloudDelivery[] }>("/v1/context-deliveries");
export const revokeConnector = (connectorId: string) =>
  cloudFetch<{ revoked: boolean }>(`/v1/connectors/${encodeURIComponent(connectorId)}`, {
    method: "DELETE"
  });
