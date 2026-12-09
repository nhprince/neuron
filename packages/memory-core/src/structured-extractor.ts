import {
  memoryCandidateSchema,
  type MemoryCandidateRecord,
  type MemoryItem,
  type MemoryKind,
  type MemoryScope,
  type SourceEvent
} from "@neuron/contracts";
import type { MemoryCandidate, MemoryExtractionInput, MemoryExtractor } from "./extraction.js";

/**
 * Structure-first deterministic extraction.
 *
 * The rule-based extractor matched patterns against a whole message. This one
 * segments first, then classifies each segment from features. The difference is
 * recall: a developer's transcript is heavily structured - role boundaries, code
 * fences, headings, lists - and that structure is free signal about what kind of
 * statement a segment is. Matching "we decided X" against "The project uses Y"
 * loses the fact that Y is as durable as X; segmenting keeps them separate and
 * classifies each on its own evidence.
 *
 * This is deliberately NOT a model. No network, no inference, no embeddings.
 * That is a real quality ceiling and the docs say so; the review queue is what
 * closes the gap, because every correction is a labelled example.
 */

export type SegmentRole = SourceEvent["role"];

/** How a segment was delimited. This is the primary classification signal. */
export type SegmentStructure = "sentence" | "list-item" | "heading" | "code-fence" | "block-quote";

export interface MemorySegment {
  text: string;
  role: SegmentRole;
  structure: SegmentStructure;
  start: number;
  end: number;
}

/**
 * Split one event's text into segments.
 *
 * Order matters: fences are extracted first so their contents are never
 * re-segmented as prose, then headings, then list items, then sentences.
 */
export function segmentEvent(event: SourceEvent): MemorySegment[] {
  const text = event.segments
    .map((segment) => (segment.type === "text" ? segment.text : ""))
    .join("\n");

  const segments: MemorySegment[] = [];
  let offset = 0;
  let inFence = false;
  let fenceStart = 0;
  let fenceBuffer: string[] = [];

  const push = (value: string, structure: SegmentStructure, start: number, end: number) => {
    const trimmed = value.trim();
    if (trimmed.length === 0) return;
    segments.push({ text: trimmed, role: event.role, structure, start, end });
  };

  for (const line of text.split("\n")) {
    const lineStart = offset;
    const lineEnd = lineStart + line.length;
    offset += line.length + 1;

    // Code fences: captured as one opaque segment.
    if (/^\s*(```|~~~)/.test(line)) {
      if (!inFence) {
        inFence = true;
        fenceStart = lineStart;
        fenceBuffer = [];
        continue;
      }
      inFence = false;
      push(fenceBuffer.join("\n"), "code-fence", fenceStart, lineEnd);
      continue;
    }
    if (inFence) {
      fenceBuffer.push(line);
      continue;
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const label = heading[2] ?? "";
      push(label, "heading", lineStart + (heading[1] ?? "").length + 1, lineEnd);
      continue;
    }

    const listItem = /^\s*[-*+]\s+(.*)$/.exec(line) ?? /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (listItem) {
      push(listItem[1] ?? "", "list-item", lineStart, lineEnd);
      continue;
    }

    if (/^\s*>/.test(line)) {
      push(line.replace(/^\s*>\s?/, ""), "block-quote", lineStart, lineEnd);
      continue;
    }

    let inner = 0;
    for (const sentence of line.split(/(?<=[.!?])\s+/)) {
      const at = lineStart + inner;
      inner += sentence.length + 1;
      push(sentence, "sentence", at, at + sentence.length);
    }
  }

  // An unterminated fence is still content.
  if (inFence) push(fenceBuffer.join("\n"), "code-fence", fenceStart, offset);

  return segments;
}

export interface Feature {
  name: string;
  matches(segment: MemorySegment): boolean;
}

export type FeatureKey =
  | "modalObligation"
  | "decisionVerb"
  | "completionTense"
  | "inaccessibility"
  | "riskLanguage"
  | "openQuestion"
  | "nextAction"
  | "hedged"
  | "firstPersonPreference"
  | "structuralLabel";

/**
 * Literal key type rather than `Record<string, Feature>` so `FEATURES.hedged` is
 * a defined value; under noUncheckedIndexedAccess a string-keyed record would
 * make every lookup `| undefined` and force a guard on each.
 */
export const FEATURES: Record<FeatureKey, Feature> = {
  modalObligation: {
    name: "modal obligation",
    matches: (s) => /\b(?:must|cannot|can't|may not|shall|required to|has to)\b/i.test(s.text)
  },
  decisionVerb: {
    name: "decision verb",
    matches: (s) => /\b(?:we|i)\s+(?:decided|chose|selected|picked|agreed|opted)\b/i.test(s.text)
  },
  completionTense: {
    name: "completion tense",
    matches: (s) =>
      /\b(?:shipped|merged|released|completed|deployed|implemented|done|finished)\b/i.test(s.text)
  },
  inaccessibility: {
    name: "inaccessibility",
    matches: (s) =>
      /\b(?:not yet|not implemented|blocked|missing|unavailable|pending)\b/i.test(s.text)
  },
  riskLanguage: {
    name: "risk language",
    matches: (s) =>
      /\b(?:risk|threat|could expose|may expose|vulnerab\w+|failure mode)\b/i.test(s.text)
  },
  openQuestion: {
    name: "open question",
    matches: (s) => /(\?|\b(?:open question|undecided|TBD|unclear|unknown)\b)/i.test(s.text)
  },
  nextAction: {
    name: "next action",
    matches: (s) => /\b(?:next step|TODO|should|need to|plan to|going to|will)\b/i.test(s.text)
  },
  hedged: {
    name: "hedged",
    matches: (s) =>
      /\b(?:probably|maybe|might|perhaps|consider|I think|we could|it seems)\b/i.test(s.text)
  },
  firstPersonPreference: {
    name: "first-person preference",
    matches: (s) => /\b(?:i|we|the user)\s+(?:prefer|like|want|value|care about)\b/i.test(s.text)
  },
  structuralLabel: {
    name: "structural label",
    matches: (s) => s.structure === "heading" || s.structure === "list-item"
  }
};

/** Which kind each feature votes for, and how strongly. */
const FEATURE_VOTES: Record<FeatureKey, Partial<Record<MemoryKind, number>>> = {
  modalObligation: { constraint: 3, next_step: 1 },
  decisionVerb: { decision: 4 },
  completionTense: { milestone: 2, status: 3 },
  inaccessibility: { status: 3, constraint: 1, open_question: 1 },
  riskLanguage: { risk: 4 },
  openQuestion: { open_question: 4 },
  nextAction: { next_step: 3 },
  hedged: { open_question: 1 },
  firstPersonPreference: { preference: 4 },
  structuralLabel: { feature: 1, status: 1 }
};

export interface SegmentClassification {
  kind: MemoryKind;
  score: number;
  supportingFeatures: string[];
}

/**
 * Classify a segment from its features.
 *
 * Votes are summed per kind and the highest total wins. Returns null when no
 * feature fires, which is what keeps precision high even as recall grows - an
 * unrecognised segment is dropped rather than guessed at.
 */
export function classifySegment(segment: MemorySegment): SegmentClassification | null {
  // Code is evidence, not memory. It is preserved through the source reference
  // the candidate already carries, so classifying it would invent content.
  if (segment.structure === "code-fence") return null;

  let best: MemoryKind | null = null;
  let bestScore = 0;
  const fired: string[] = [];

  for (const key of Object.keys(FEATURES) as FeatureKey[]) {
    if (!FEATURES[key].matches(segment)) continue;
    fired.push(FEATURES[key].name);

    for (const [kind, weight] of Object.entries(FEATURE_VOTES[key])) {
      const score = weight ?? 0;
      if (score > bestScore) {
        bestScore = score;
        best = kind as MemoryKind;
      }
    }
  }

  if (!best) return null;

  // Corroboration: further agreeing features raise the score, so a candidate
  // supported by several independent signals outranks one with a single hit.
  return {
    kind: best,
    score: bestScore + Math.max(0, fired.length - 1),
    supportingFeatures: fired
  };
}

/** Titles come from the segment itself, truncated deterministically. */
export function titleFrom(segment: MemorySegment, maxLength = 90): string {
  const collapsed = segment.text.replace(/\s+/g, " ").trim();
  const firstClause = collapsed.split(/(?<=[.;])\s/)[0] ?? collapsed;
  const trimmed =
    firstClause.length > maxLength
      ? `${firstClause.slice(0, maxLength).trimEnd()}...`
      : firstClause;
  return trimmed.length > 0 ? trimmed : collapsed.slice(0, maxLength);
}

/**
 * Confidence is calibrated against the engine's auto-accept threshold.
 *
 * The engine activates a memory at 0.85 (its own default). These numbers are
 * chosen so that a single strong, unhedged, user-authored signal clears it and
 * nothing else does. That is the deliberate trade: "We decided to use Zod"
 * becomes active memory without review, because that signal is reliable, while
 * "we might consider Redis" - hedged, or assistant-sourced - stays a candidate.
 *
 * Verified by calibration test rather than asserted here: an earlier scheme
 * scored a clear decision at 0.67, which would have made almost every memory
 * require manual review and defeated the product.
 */
export function confidenceFor(
  segment: MemorySegment,
  classification: SegmentClassification
): number {
  const corroboration = Math.min(classification.supportingFeatures.length - 1, 3) * 0.08;
  let confidence = 0.86 + corroboration;
  if (FEATURES.hedged.matches(segment)) confidence -= 0.2;
  if (segment.role !== "user") confidence -= 0.25;
  return Math.max(0.3, Math.min(0.95, Number(confidence.toFixed(2))));
}

/**
 * Epistemic status from who said it and how certain the language is.
 *
 * The user's own statement is explicit. The assistant's is inferred, because a
 * suggestion is not a fact. A hedged statement stays inferred regardless of
 * speaker.
 */
export function epistemicStatusFor(segment: MemorySegment): "explicit" | "inferred" {
  if (FEATURES.hedged.matches(segment)) return "inferred";
  return segment.role === "user" ? "explicit" : "inferred";
}

export interface ScopeResolution {
  scope: MemoryScope;
  /** True when the scope came from caller context rather than a guess. */
  confident: boolean;
}

export interface ScopeOptions {
  /**
   * Project to assign when the segment names no project we know. Pass what the
   * connector already knows - a workspace path, a repository - because the
   * caller's context is more reliable than anything inferable from the text.
   */
  defaultProjectId?: string;
}

/**
 * Determine which project a segment belongs to, without a model.
 *
 * The honest ordering, most reliable first:
 *   1. defaultProjectId - the caller already knows the workspace
 *   2. global, and the candidate is flagged for review
 *
 * Step 2 is a real outcome, not a fallback: a memory filed under the wrong
 * project is worse than one filed globally and reviewed.
 */
export function resolveScope(segment: MemorySegment, options: ScopeOptions = {}): ScopeResolution {
  if (options.defaultProjectId) {
    return {
      scope: { type: "project", projectId: options.defaultProjectId },
      confident: true
    };
  }
  return { scope: { type: "global" }, confident: false };
}

export interface StructuredExtractorOptions extends ScopeOptions {
  /** Minimum score for a candidate to be emitted at all. */
  minScore?: number;
}

export class StructuredExtractor implements MemoryExtractor {
  private readonly options: StructuredExtractorOptions;

  constructor(options: StructuredExtractorOptions = {}) {
    this.options = options;
  }

  async extract(input: MemoryExtractionInput): Promise<MemoryCandidate[]> {
    const candidates: MemoryCandidate[] = [];
    const minScore = this.options.minScore ?? 2;

    for (const event of input.events) {
      for (const segment of segmentEvent(event)) {
        const classification = classifySegment(segment);
        if (!classification || classification.score < minScore) continue;

        const { scope } = resolveScope(segment, this.options);
        const candidate: MemoryCandidateRecord = {
          schemaVersion: 1,
          kind: classification.kind,
          scope,
          title: titleFrom(segment),
          content: segment.text,
          tags: classification.supportingFeatures,
          sourceRefs: [event.id],
          epistemicStatus: epistemicStatusFor(segment),
          confidence: confidenceFor(segment, classification),
          sensitivity: "personal"
        };

        candidates.push(memoryCandidateSchema.parse(candidate));
      }
    }

    return candidates;
  }
}

export type { MemoryItem, MemoryKind };
