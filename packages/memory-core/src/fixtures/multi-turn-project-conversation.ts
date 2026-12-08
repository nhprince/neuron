import type { SourceEvent } from "@neuron/contracts";

/**
 * A synthetic multi-turn project conversation, used to evaluate extraction
 * quality end to end.
 *
 * Every utterance is invented for this fixture. It describes a project that does
 * not exist, contains no credentials, no keys, and nothing derived from a real
 * person's conversation. The only intentional sensitivity cases are the two at
 * the end, which exist to prove the extractor withholds them.
 *
 * Roles alternate the way a real session does: the user states facts and
 * decisions, the assistant offers suggestions, and one tool result appears.
 * Statements the assistant makes are deliberately plausible so the evaluation
 * can prove they are not promoted to facts.
 */

export const FIXTURE_PROJECT_ID = "lantern";

const CONVERSATION_ID = "conversation-lantern-001";

function message(index: number, role: "user" | "assistant" | "tool", text: string): SourceEvent {
  const minute = (offset: number) => `2026-12-01T09:${String(offset).padStart(2, "0")}:00.000Z`;
  return {
    schemaVersion: 1,
    id: `lantern-msg-${index}`,
    idempotencyKey: `lantern:conversation-001:msg-${index}`,
    providerId: "synthetic-assistant",
    integrationId: "synthetic-connector",
    conversationId: CONVERSATION_ID,
    messageId: `msg-${index}`,
    role,
    segments: [{ type: "text", text }],
    occurredAt: minute(index),
    capturedAt: minute(index + 1)
  };
}

export const multiTurnProjectConversation: SourceEvent[] = [
  message(
    1,
    "user",
    "Lantern is a self-hosted analytics service that keeps event data inside the customer's own network."
  ),
  message(
    2,
    "user",
    "The service uses PostgreSQL for durable event storage and Node.js for the ingestion worker."
  ),
  message(3, "user", "The API is built with Hono so it runs on both Node and edge runtimes."),
  message(4, "user", "We decided to use Zod for every contract at the integration boundary."),
  message(5, "user", "We chose ClickHouse for the reporting rollups, not for the raw events."),
  message(
    6,
    "assistant",
    "We should consider adding a Redis cache in front of the dashboard queries."
  ),
  message(7, "user", "The deployment must not require a cloud vendor account to start."),
  message(
    8,
    "user",
    "Ingestion cannot block on the reporting database, so rollups run in a separate queue."
  ),
  message(9, "tool", "Migration 0047 must be applied before the worker binary is upgraded."),
  message(10, "user", "Encryption at rest is implemented for the event store."),
  message(
    11,
    "user",
    "Single-tenant mode is not yet available, it is blocked on the tenant router."
  ),
  message(
    12,
    "user",
    "A browser-origin compromise could expose event data while the worker is unlocked."
  ),
  message(
    13,
    "user",
    "Open question: whether the reporting rollups should run hourly or on a trigger."
  ),
  message(14, "user", "Next step is to finish the retention policy before the first beta."),
  message(
    15,
    "user",
    "The retention policy is still open, no one has decided how long raw events are kept."
  ),
  message(16, "user", "The import CLI supports replaying a gzipped NDJSON archive."),
  message(
    17,
    "user",
    "The user prefers plain-language error messages without internal service names."
  ),
  message(18, "user", "We shipped the first beta milestone last week."),
  message(19, "user", "I prefer explicit confirmation for anything that deletes customer data."),
  message(
    20,
    "user",
    "The recovery phrase for the event store must never be written to the database."
  ),
  message(21, "user", "My salary is not relevant to this project and must stay private.")
];

/**
 * Queries used to evaluate retrieval. Each names a concern the conversation
 * actually covers, so a correct packer returns something and an over-broad
 * packer returns everything.
 */
export const fixtureRetrievalQueries = [
  "how is event data stored and encrypted",
  "what is the retention policy",
  "what decisions were made about the stack",
  "what could go wrong with the deployment"
] as const;
