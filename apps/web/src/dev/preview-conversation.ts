import type { SourceEvent } from "@neuron/contracts";

/**
 * A synthetic conversation used to seed the development preview.
 *
 * Every utterance is invented. It describes NEURON itself, which is already
 * public in this repository, and contains no credentials, no keys, and nothing
 * derived from a real person's conversation.
 *
 * These messages exist so the Memory Library and the project dossier are
 * populated by running the real MemoryEngine and the real RuleBasedMemoryExtractor
 * over them, rather than by hand-authoring records that look plausible. What the
 * preview shows is therefore what the extraction pipeline actually produces,
 * including what it deliberately withholds.
 */

function message(index: number, role: "user" | "assistant" | "tool", text: string): SourceEvent {
  const clock = (offset: number) => `2026-12-01T09:${String(offset % 60).padStart(2, "0")}:00.000Z`;
  return {
    schemaVersion: 1,
    id: `preview-msg-${index}`,
    idempotencyKey: `preview:conversation:msg-${index}`,
    providerId: "synthetic-assistant",
    integrationId: "synthetic-connector",
    conversationId: "preview-conversation",
    messageId: `msg-${index}`,
    role,
    segments: [{ type: "text", text }],
    occurredAt: clock(index),
    capturedAt: clock(index + 1)
  };
}

export const previewConversation: SourceEvent[] = [
  message(
    1,
    "user",
    "NEURON is an open-source, privacy-first memory layer that carries context across multiple AI assistants."
  ),
  message(
    2,
    "user",
    "The API is built with Hono so the same routes run on Cloudflare Workers and on Node."
  ),
  message(
    3,
    "user",
    "The service uses PostgreSQL with Drizzle ORM for the ciphertext-only sync schema."
  ),
  message(4, "user", "The web interface is React with Vite, and the shared contracts use Zod."),
  message(5, "user", "Tests run on Vitest and browser protocol vectors run on Playwright."),
  message(
    6,
    "user",
    "We decided to keep PostgreSQL as the canonical database rather than moving to D1."
  ),
  message(
    7,
    "user",
    "We chose Neon Object Storage behind an S3-compatible abstraction instead of Cloudflare R2."
  ),
  message(
    8,
    "user",
    "The managed cloud vault must not receive plaintext memory or user decryption keys."
  ),
  message(
    9,
    "user",
    "The local vault cannot rely on browser IndexedDB as a confidentiality boundary."
  ),
  message(10, "tool", "The migration must be reviewed before it is applied to any real database."),
  message(11, "user", "Encrypted local storage is implemented as a repository boundary."),
  message(
    12,
    "user",
    "The production VaultCipher is not yet available, it is blocked pending review."
  ),
  message(
    13,
    "user",
    "A browser-origin compromise could expose unlocked memory while the vault is open."
  ),
  message(14, "user", "Open question: which two assistants should be the first provider pair."),
  message(15, "user", "Next step is to commission the independent Protocol V1 review."),
  message(
    16,
    "user",
    "The memory library supports search, category filters, and lifecycle actions."
  ),
  message(17, "user", "NEURON shipped the first versioned memory domain and its CI pipeline."),
  message(18, "user", "I prefer plain-language explanations over technical jargon in the UI."),
  message(
    19,
    "user",
    "The user wants provenance and confidence visible on every extracted memory."
  ),
  // Both of these are deliberately present so the preview demonstrates the
  // pipeline withholding them: an assistant suggestion is not a fact, and
  // credential-shaped content must never activate on its own.
  message(20, "assistant", "We need to add a background queue so extraction scales better."),
  message(21, "user", "The recovery phrase for the vault must never be written to the database.")
];
