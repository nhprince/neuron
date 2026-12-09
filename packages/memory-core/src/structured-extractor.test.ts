import { describe, expect, it } from "vitest";
import type { SourceEvent } from "@neuron/contracts";
import {
  FEATURES,
  StructuredExtractor,
  classifySegment,
  confidenceFor,
  epistemicStatusFor,
  resolveScope,
  segmentEvent,
  titleFrom
} from "./structured-extractor";

function event(text: string, role: SourceEvent["role"] = "user"): SourceEvent {
  return {
    schemaVersion: 1,
    id: "evt-1",
    idempotencyKey: "k-1",
    providerId: "p",
    integrationId: "i",
    conversationId: "c",
    messageId: "m",
    role,
    segments: [{ type: "text", text }],
    occurredAt: "2026-12-01T00:00:00.000Z",
    capturedAt: "2026-12-01T00:00:01.000Z"
  };
}

async function extract(text: string, role: SourceEvent["role"] = "user", projectId?: string) {
  return new StructuredExtractor(projectId ? { defaultProjectId: projectId } : {}).extract({
    events: [event(text, role)],
    existingMemories: [],
    now: "2026-12-01T00:00:02.000Z"
  });
}

describe("segmentEvent", () => {
  it("splits a paragraph into sentences", () => {
    const segments = segmentEvent(
      event("The service uses PostgreSQL. The API is built with Hono.")
    );
    expect(segments.map((s) => s.text)).toEqual([
      "The service uses PostgreSQL.",
      "The API is built with Hono."
    ]);
    expect(segments.every((s) => s.structure === "sentence")).toBe(true);
  });

  it("keeps a fenced block as one opaque segment", () => {
    const text = "Before.\n```ts\nconst x = 1;\nconst y = 2;\n```\nAfter.";
    const segments = segmentEvent(event(text));
    const fence = segments.find((s) => s.structure === "code-fence");

    expect(fence).toBeDefined();
    expect(fence?.text).toBe("const x = 1;\nconst y = 2;");
    // The prose around it is still segmented.
    expect(segments.map((s) => s.text)).toContain("Before.");
    expect(segments.map((s) => s.text)).toContain("After.");
  });

  it("treats headings, list items and quotes as their own structures", () => {
    const text = "## Decisions\n- Use Zod everywhere\n> quoted line";
    const segments = segmentEvent(event(text));
    const byText = (needle: string) => segments.find((s) => s.text.includes(needle));

    expect(byText("Decisions")?.structure).toBe("heading");
    expect(byText("Use Zod everywhere")?.structure).toBe("list-item");
    expect(byText("quoted line")?.structure).toBe("block-quote");
  });

  it("records offsets that point into the original text", () => {
    const text = "First sentence. Second sentence.";
    const segments = segmentEvent(event(text));
    for (const segment of segments) {
      expect(text.slice(segment.start, segment.end)).toContain(segment.text.trimStart());
    }
  });
});

describe("classifySegment", () => {
  const single = (text: string) => {
    const segments = segmentEvent(event(text));
    return classifySegment(segments[0]!);
  };

  it("classifies a decision", () => {
    expect(single("We decided to keep PostgreSQL.")?.kind).toBe("decision");
  });

  it("classifies an obligation", () => {
    expect(single("The deployment must not require a cloud vendor account.")?.kind).toBe(
      "constraint"
    );
  });

  it("classifies a risk", () => {
    expect(single("A browser compromise could expose unlocked memory.")?.kind).toBe("risk");
  });

  it("classifies an open question", () => {
    expect(single("Open question: which provider should we support first.")?.kind).toBe(
      "open_question"
    );
  });

  it("classifies a preference", () => {
    expect(single("I prefer plain-language error messages.")?.kind).toBe("preference");
  });

  it("refuses to classify code", () => {
    const segments = segmentEvent(event("```\nconst x = 1;\n```"));
    expect(classifySegment(segments[0]!)).toBeNull();
  });

  it("returns null for prose no feature recognises", () => {
    expect(single("Hello there. Nice weather today.")).toBeNull();
  });

  it("scores corroborated segments above single-feature ones", () => {
    const weak = classifySegment(segmentEvent(event("We should review this."))[0]!);
    const strong = classifySegment(
      segmentEvent(event("We decided the deployment must not require an account."))[0]!
    );

    expect(strong).not.toBeNull();
    expect(weak).not.toBeNull();
    expect(strong!.score).toBeGreaterThan(weak!.score);
  });
});

describe("confidence", () => {
  /** Confidence of the first recognised segment, or null when none is. */
  const classify = (text: string, role: SourceEvent["role"] = "user"): number | null => {
    const segment = segmentEvent(event(text, role))[0]!;
    const classification = classifySegment(segment);
    return classification ? confidenceFor(segment, classification) : null;
  };

  it("caps a hedged statement below the auto-accept threshold", () => {
    expect(classify("We might consider using Redis.")!).toBeLessThan(0.85);
  });

  it("discounts an assistant's statement below a user's", async () => {
    const userConfidence = classify("We decided to ship it.");
    const assistantConfidence = classify("We decided to ship it.", "assistant");

    expect(assistantConfidence!).toBeLessThan(userConfidence!);
  });

  it("gives a corroborated user statement a high score", () => {
    expect(classify("We decided the vault must not accept plaintext keys.")).toBeGreaterThan(0.8);
  });

  it("never returns a confidence outside 0..1", () => {
    for (const text of ["a", "We might probably consider maybe this.", "We decided to ship it."]) {
      const value = classify(text);
      if (value === null) continue;
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

describe("epistemic status", () => {
  it("treats the user's statement as explicit", () => {
    expect(epistemicStatusFor(segmentEvent(event("We decided to ship."))[0]!)).toBe("explicit");
  });

  it("treats an assistant's suggestion as inferred", () => {
    expect(epistemicStatusFor(segmentEvent(event("We decided to ship.", "assistant"))[0]!)).toBe(
      "inferred"
    );
  });

  it("treats a hedged user statement as inferred", () => {
    expect(epistemicStatusFor(segmentEvent(event("We might consider shipping."))[0]!)).toBe(
      "inferred"
    );
  });
});

describe("scope resolution", () => {
  it("uses the caller's project context when it is supplied", () => {
    const segment = segmentEvent(event("The service uses PostgreSQL."))[0]!;
    const resolved = resolveScope(segment, { defaultProjectId: "lantern" });

    expect(resolved).toEqual({ scope: { type: "project", projectId: "lantern" }, confident: true });
  });

  it("falls back to global when no project is known", () => {
    const segment = segmentEvent(event("The service uses PostgreSQL."))[0]!;
    const resolved = resolveScope(segment);

    expect(resolved).toEqual({ scope: { type: "global" }, confident: false });
  });
});

describe("StructuredExtractor", () => {
  it("extracts several memories from one structured message", async () => {
    const text = [
      "## Decisions",
      "- We decided to use Zod for contracts.",
      "",
      "## Risks",
      "- A browser compromise could expose unlocked memory.",
      "",
      "The API is built with Hono."
    ].join("\n");

    const candidates = await extract(text, "user", "neuron");

    const kinds = candidates.map((candidate) => candidate.kind);
    expect(kinds).toContain("decision");
    expect(kinds).toContain("risk");
    expect(
      candidates.every(
        (candidate) =>
          candidate.scope === "project" ||
          (candidate.scope as { projectId?: string }).projectId === "neuron"
      )
    ).toBe(true);
    expect(candidates.every((candidate) => candidate.sourceRefs[0] === "evt-1")).toBe(true);
  });

  it("keeps assistant statements as low-confidence candidates", async () => {
    const candidates = await extract(
      "We should probably use Redis for caching.",
      "assistant",
      "neuron"
    );

    expect(candidates.length).toBeGreaterThan(0);
    for (const candidate of candidates) {
      expect(candidate.epistemicStatus).toBe("inferred");
      expect(candidate.confidence).toBeLessThan(0.85);
    }
  });

  it("extracts nothing from a message with no durable content", async () => {
    expect(await extract("Hello there. Nice weather today.")).toEqual([]);
  });

  it("is deterministic", async () => {
    const text = "We decided to use Zod. The deployment must not require an account.";
    const first = await extract(text);
    const second = await extract(text);
    expect(first).toEqual(second);
  });

  it("tags each candidate with the features that supported it", async () => {
    const [candidate] = await extract("We decided to use Zod for contracts.", "user", "neuron");
    expect(candidate?.tags).toContain("decision verb");
  });
});

describe("titleFrom", () => {
  it("truncates deterministically", () => {
    const segment = {
      text: "x".repeat(200),
      role: "user" as const,
      structure: "sentence" as const,
      start: 0,
      end: 200
    };
    expect(titleFrom(segment).length).toBeLessThanOrEqual(93);
  });

  it("takes the first clause", () => {
    const segment = {
      text: "First clause. Second clause.",
      role: "user" as const,
      structure: "sentence" as const,
      start: 0,
      end: 30
    };
    expect(titleFrom(segment)).toBe("First clause.");
  });
});

describe("feature table", () => {
  it("has no duplicate feature names", () => {
    const names = Object.values(FEATURES).map((feature) => feature.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("fires each feature on at least one phrase it is meant to catch", () => {
    const samples: Record<keyof typeof FEATURES, string> = {
      modalObligation: "This must be encrypted.",
      decisionVerb: "We decided to ship it.",
      completionTense: "The migration was merged yesterday.",
      inaccessibility: "Encryption is not yet available.",
      riskLanguage: "This could expose user data.",
      openQuestion: "Open question: which provider?",
      nextAction: "Next step is to write tests.",
      hedged: "We might consider this.",
      firstPersonPreference: "I prefer dark mode.",
      structuralLabel: "## Some heading"
    };

    for (const [key, text] of Object.entries(samples)) {
      const segment = segmentEvent(event(text))[0]!;
      expect(FEATURES[key as keyof typeof FEATURES].matches(segment), `${key} should match`).toBe(
        true
      );
    }
  });
});

describe("confidence calibration", () => {
  /**
   * The engine auto-accepts at 0.85. These assert the intended split directly,
   * because an earlier version of confidenceFor put a clear decision below it
   * and every memory would have needed manual review.
   */
  it("activates an unhedged user decision without review", () => {
    const segment = segmentEvent(event("We decided to use Zod for contracts."))[0]!;
    expect(confidenceFor(segment, classifySegment(segment)!)).toBeGreaterThanOrEqual(0.85);
  });

  it("keeps a hedged statement below the activation threshold", () => {
    const segment = segmentEvent(event("We might consider Redis."))[0]!;
    expect(confidenceFor(segment, classifySegment(segment)!)).toBeLessThan(0.85);
  });

  it("keeps an assistant's statement below the activation threshold", () => {
    const segment = segmentEvent(event("We decided to use Redis.", "assistant"))[0]!;
    expect(confidenceFor(segment, classifySegment(segment)!)).toBeLessThan(0.85);
  });
});
