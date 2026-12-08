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
 * A deterministic extractor with no model and no network access.
 *
 * This is the local/test implementation of the MemoryExtractor port. It exists
 * so the engine, the dossier builder and the context packer can be exercised
 * end to end before any inference provider is selected, which is exactly what
 * ADR-0005 permits for early development.
 *
 * It is deliberately conservative and never invents: a candidate is produced
 * only when a pattern matches real text, every candidate carries the source
 * event it came from, and anything the pattern does not understand is dropped
 * rather than guessed at. A model-backed extractor should replace this for
 * production; the port is the seam that makes that a drop-in change.
 *
 * Determinism matters for the evaluation suite: the same input events always
 * produce the same candidates, in the same order and with the same confidence,
 * with no clock or randomness of its own. The caller supplies `now`.
 */

export interface RuleBasedExtractorOptions {
  /**
   * Scope produced candidates to this project. Omit it to emit global-scope
   * memories. Scope is configuration rather than inference because deciding
   * from free text which project a statement belongs to is itself a guess the
   * caller should own.
   */
  projectId?: string;
}

interface Rule {
  kind: MemoryKind;
  pattern: RegExp;
  tags: readonly string[];
}

/** Confidence is per epistemic status, not per rule: the status carries the trust. */
const CONFIDENCE_BY_STATUS: Record<string, number> = {
  explicit: 0.9,
  inferred: 0.55,
  imported: 0.6
};

/**
 * Ordered rules. Each is applied to the text of a source event.
 *
 * Every rule that matches emits its own candidate, because a single statement
 * often carries more than one true fact: "The service uses PostgreSQL and
 * Node.js" is both an architecture fact and two technology facts. Selecting only
 * the first match would silently discard the rest, and the dossier would be
 * thinner than the conversation it came from.
 *
 * Duplicate suppression is by (kind, normalised title), so restating the same
 * fact across messages still yields one memory.
 */
const RULES: readonly Rule[] = [
  {
    kind: "decision",
    pattern:
      /\b(?:we|i)\s+(?:decided|chose|choose|selected|picked|agreed)\b[^.]{0,160}|(?:^|\s)decision\s*:[^.]{0,160}/iu,
    tags: ["decision"]
  },
  {
    kind: "constraint",
    pattern:
      /\b(?:must|cannot|can't|may not|is not allowed|are not allowed|is blocked|is not permitted)\b[^.]{0,160}/iu,
    tags: ["constraint"]
  },
  {
    kind: "risk",
    pattern:
      /\b(?:risk|threat|could expose|may expose|vulnerable|vulnerability|failure mode|fails to)\b[^.]{0,160}/iu,
    tags: ["risk"]
  },
  {
    kind: "open_question",
    pattern:
      /\b(?:open question|still open|undecided|not yet decided|remains? unknown|whether to)\b[^.]{0,160}/iu,
    tags: ["open-question"]
  },
  {
    kind: "next_step",
    pattern:
      /\b(?:next step|TODO|we need to|should (?:next|then)|remaining work|blocked until)\b[^.]{0,160}/iu,
    tags: ["next-step"]
  },
  {
    kind: "status",
    pattern:
      /\b(?:is|are)\s+(?:not\s+)?(?:implemented|available|working|connected|supported|merged|tested)\b[^.]{0,160}|\b(?:not yet|still missing|not wired)\b[^.]{0,160}/iu,
    tags: ["status"]
  },
  {
    kind: "milestone",
    pattern: /\b(?:milestone|shipped|released|cut a release)\b[^.]{0,160}/iu,
    tags: ["milestone"]
  },
  {
    kind: "architecture",
    pattern:
      /\barchitecture\b[^.]{0,160}|\bthe\s+(?:api|service|app|system|client|store)\s+(?:uses|is built with|is built on|relies on)\b[^.]{0,160}/iu,
    tags: ["architecture"]
  },
  {
    // "Lantern is a self-hosted analytics service" and its relatives. Ordered
    // before technology so a sentence that both describes the project and names
    // a tool is filed as the overview rather than the tool.
    kind: "project_overview",
    pattern:
      /\bNEURON\s+is\b[^.]{0,160}|\bthe project\s+(?:is|aims to|exists to)\b[^.]{0,160}|\b[\p{Lu}][\p{L}]*\s+is\s+(?:a|an)\s+[\p{L}][^.]{0,160}/u,
    tags: ["project-overview"]
  },
  {
    kind: "technology",
    pattern:
      /\b(?:PostgreSQL|Postgres|React|TypeScript|Hono|Vite|Drizzle|Zod|Cloudflare Workers|Workers Static Assets|Neon|pnpm|WXT|Tauri|Node\.?js|Tailwind|Playwright|Vitest|IndexedDB|SQLite|Redis|Docker)\b[^.]{0,160}/iu,
    tags: ["technology"]
  },
  {
    kind: "feature",
    pattern: /\b(?:supports?|allows? (?:users? )?to|provides?|enables?)\b[^.]{0,160}/iu,
    tags: ["feature"]
  },
  {
    kind: "preference",
    pattern:
      /\b(?:i|we|the user)\s+(?:prefer|prefers|like|likes|want|wants|value|values)\b[^.]{0,160}/iu,
    tags: ["preference"]
  }
];

/**
 * Content that looks like it should never leave the device. Conservative by
 * design: matching one of these makes the memory `sensitive` or `restricted`,
 * which the engine's auto-accept policy will not activate without a human.
 */
const SENSITIVE_PATTERNS: readonly { pattern: RegExp; sensitivity: "sensitive" | "restricted" }[] =
  [
    {
      pattern:
        /\b(?:recovery (?:phrase|secret)|mnemonic|private key|secret key|api[ _-]?key|access token|password|credential)\b/iu,
      sensitivity: "restricted"
    },
    {
      pattern:
        /\b(?:salary|health|medical|religion|political|address|phone number|date of birth)\b/iu,
      sensitivity: "sensitive"
    }
  ];

const MAX_TITLE = 90;

function titleFrom(text: string): string {
  const collapsed = text.replace(/\s+/gu, " ").trim();
  const firstClause = collapsed.split(/(?<=[.;])\s/u)[0] ?? collapsed;
  const trimmed =
    firstClause.length > MAX_TITLE ? `${firstClause.slice(0, MAX_TITLE).trimEnd()}…` : firstClause;
  return trimmed.length > 0 ? trimmed : collapsed.slice(0, MAX_TITLE);
}

function classifySensitivity(text: string): "personal" | "sensitive" | "restricted" {
  for (const { pattern, sensitivity } of SENSITIVE_PATTERNS) {
    if (pattern.test(text)) return sensitivity;
  }
  return "personal";
}

/**
 * Map a source event to an epistemic status. A statement the user made is
 * explicit. Something an assistant said is a suggestion, not a fact, so it is
 * inferred. Tool output is imported, because its reliability differs and the
 * schema has a status for exactly that. Anything else is not extracted at all.
 */
function statusForRole(role: SourceEvent["role"]): "explicit" | "inferred" | "imported" | null {
  switch (role) {
    case "user":
      return "explicit";
    case "assistant":
      return "inferred";
    case "tool":
      return "imported";
    default:
      return null;
  }
}

function eventText(event: SourceEvent): string {
  return event.segments
    .map((segment) => (segment.type === "text" ? segment.text : ""))
    .join(" ")
    .trim();
}

export class RuleBasedMemoryExtractor implements MemoryExtractor {
  // Explicitly unioned rather than optional: under exactOptionalPropertyTypes a
  // `?: string` property cannot be assigned a `string | undefined` value.
  private readonly projectId: string | undefined;

  constructor(options: RuleBasedExtractorOptions = {}) {
    this.projectId = options.projectId;
  }

  async extract(input: MemoryExtractionInput): Promise<MemoryCandidate[]> {
    const candidates: MemoryCandidate[] = [];
    const seen = new Set<string>();
    // A local const so TypeScript narrows it; `this.projectId` stays optional
    // in a ternary and would not narrow under exactOptionalPropertyTypes. The
    // explicit annotation keeps the discriminated-union literals from widening.
    const projectId = this.projectId;
    const scope: MemoryScope = projectId ? { type: "project", projectId } : { type: "global" };

    for (const event of input.events) {
      const epistemicStatus = statusForRole(event.role);
      if (!epistemicStatus) continue;

      const text = eventText(event);
      if (text.length === 0) continue;

      for (const rule of RULES) {
        if (!rule.pattern.test(text)) continue;

        const title = titleFrom(text);
        // The same statement repeated across messages should not become N copies.
        const dedupeKey = `${rule.kind}:${title.toLocaleLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const candidate: MemoryCandidateRecord = {
          schemaVersion: 1,
          kind: rule.kind,
          title,
          content: text,
          tags: [...rule.tags],
          sourceRefs: [event.id],
          epistemicStatus,
          confidence: CONFIDENCE_BY_STATUS[epistemicStatus] ?? 0.5,
          sensitivity: classifySensitivity(text),
          scope
        };

        // Validate through the same schema the engine will use, so a malformed
        // candidate fails here instead of silently failing later.
        candidates.push(memoryCandidateSchema.parse(candidate));
      }
    }

    return candidates;
  }
}

/** Convenience for tests and callers that do not need the options object. */
export function createRuleBasedExtractor(
  options?: RuleBasedExtractorOptions
): RuleBasedMemoryExtractor {
  return new RuleBasedMemoryExtractor(options);
}

export type { MemoryItem };
