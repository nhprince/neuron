import { isMemoryValidAt } from "./memory-validity.js";
import type {
  ContextPacket,
  ContextRequest,
  MemoryItem,
  MemoryKind,
  Sensitivity
} from "@neuron/contracts";

export interface RankedMemory {
  item: MemoryItem;
  score: number;
}

export interface RankingOptions {
  projectId?: string;
  allowedKinds?: MemoryKind[];
  allowedSensitivities?: Sensitivity[];
  includeInferred?: boolean;
  now?: string;
  limit?: number;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "into",
  "is",
  "it",
  "of",
  "on",
  "or",
  "our",
  "that",
  "the",
  "this",
  "to",
  "was",
  "we",
  "with",
  "you",
  "your"
]);

function tokenize(value: string): string[] {
  return value
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((part) => part.length > 1 && !STOP_WORDS.has(part));
}

function isInRequestedScope(item: MemoryItem, projectId?: string): boolean {
  if (item.scope.type === "global") return true;
  return Boolean(projectId && item.scope.projectId === projectId);
}

function isAllowed(item: MemoryItem, options: RankingOptions, now: number): boolean {
  if (item.lifecycle !== "active" && item.lifecycle !== "stale") return false;
  if (item.epistemicStatus === "retracted" || !isMemoryValidAt(item, now)) return false;
  if (!isInRequestedScope(item, options.projectId)) return false;
  if (options.allowedKinds && !options.allowedKinds.includes(item.kind)) return false;
  if (options.allowedSensitivities && !options.allowedSensitivities.includes(item.sensitivity)) {
    return false;
  }
  if (options.includeInferred === false && item.epistemicStatus === "inferred") return false;
  return true;
}

function scoreItem(
  queryTokens: string[],
  query: string,
  item: MemoryItem,
  projectId?: string
): number {
  const titleTokens = tokenize(item.title);
  const contentTokens = tokenize(item.content);
  const tagTokens = item.tags.flatMap(tokenize);
  const titleSet = new Set(titleTokens);
  const contentSet = new Set(contentTokens);
  const tagSet = new Set(tagTokens);

  let score = 0;
  for (const token of queryTokens) {
    if (titleSet.has(token)) score += 5;
    if (contentSet.has(token)) score += 2;
    if (tagSet.has(token)) score += 4;
  }

  const normalizedQuery = query.toLocaleLowerCase().trim();
  if (normalizedQuery.length > 3 && item.title.toLocaleLowerCase().includes(normalizedQuery)) {
    score += 7;
  } else if (
    normalizedQuery.length > 3 &&
    item.content.toLocaleLowerCase().includes(normalizedQuery)
  ) {
    score += 3;
  }

  if (projectId && item.scope.type === "project" && item.scope.projectId === projectId) {
    score += 2;
  }
  if (item.epistemicStatus === "confirmed") score += 1;
  if (item.lifecycle === "stale") score *= 0.8;

  return score;
}

export function rankMemories(
  query: string,
  memories: MemoryItem[],
  options: RankingOptions = {}
): RankedMemory[] {
  const now = Date.parse(options.now ?? new Date().toISOString());
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  return memories
    .filter((item) => isAllowed(item, options, now))
    .map((item) => ({
      item,
      score: scoreItem(queryTokens, query, item, options.projectId)
    }))
    .filter((result) => result.score > 0)
    .sort(
      (a, b) => b.score - a.score || Date.parse(b.item.updatedAt) - Date.parse(a.item.updatedAt)
    )
    .slice(0, options.limit ?? 20);
}

/** Approximation for packing only; provider-specific tokenizers can replace it later. */
export function estimateTokens(value: string): number {
  return Math.max(1, Math.ceil(value.length / 4));
}

function itemTokenCost(item: MemoryItem): number {
  return estimateTokens([item.title, item.content, item.tags.join(" ")].join("\n"));
}

export function buildContextPacket(
  request: ContextRequest,
  memories: MemoryItem[],
  createdAt = new Date().toISOString()
): ContextPacket {
  const ranked = rankMemories(request.query, memories, {
    ...(request.projectId ? { projectId: request.projectId } : {}),
    ...(request.allowedKinds ? { allowedKinds: request.allowedKinds } : {}),
    allowedSensitivities: request.allowedSensitivities,
    includeInferred: request.includeInferred,
    now: createdAt,
    limit: request.maxItems
  });

  const items: MemoryItem[] = [];
  let estimatedTokens = 0;

  for (const result of ranked) {
    const cost = itemTokenCost(result.item);
    if (estimatedTokens + cost > request.maxTokens) continue;
    items.push(result.item);
    estimatedTokens += cost;
  }

  return {
    schemaVersion: 1,
    requestId: request.requestId,
    createdAt,
    items,
    estimatedTokens,
    omittedItems: ranked.length - items.length
  };
}
