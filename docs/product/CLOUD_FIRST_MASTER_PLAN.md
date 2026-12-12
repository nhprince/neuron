# NEURON — Cloud-First Master Product and Engineering Plan

- **Status:** Accepted implementation direction
- **Date:** 2026-12-11
- **Decision record:** [ADR-0009](../decisions/ADR-0009-CLOUD-CANONICAL-MEMORY.md)
- **Connector evidence and rollout:** [CONNECTOR_STRATEGY.md](../architecture/CONNECTOR_STRATEGY.md)
- **Product promise:** **One memory. Every intelligence.**

This document is the source of truth for NEURON's initial cloud product. Earlier local-first, ciphertext-only, and preview-only sequencing documents remain useful historical research but do not describe the initial implementation path.

## 1. The product we are building

NEURON is an open, cloud-backed memory layer for AI assistants. It captures useful information through supported connectors, preserves the original evidence and detailed structured memory, and supplies relevant context to other assistants.

The first product must make this workflow real:

```text
Work with Assistant A
→ capture the authorized conversation in the NEURON cloud
→ extract detailed, source-grounded memory
→ open Assistant B
→ retrieve only relevant context automatically where the client supports it
→ continue without manually repeating or copying the project background
```

The initial product is for the owner's personal use, but its schema and authorization boundaries must support additional accounts without a foundational rewrite.

## 2. Non-negotiable initial requirements

1. **Cloud-canonical data:** raw sources, memories, revisions, indexes, and project state live in the cloud database.
2. **Durable acknowledgement:** a connector reports an event saved only after transactional cloud persistence succeeds.
3. **Local data is disposable:** tokens, short-lived caches, and pending outbox items may exist locally; they are not the canonical memory.
4. **Real cross-assistant continuity:** the first proof uses actual assistant lifecycle APIs, not simulated local replicas.
5. **Detailed memory:** preserve architecture, features, requirements, decisions, constraints, status, milestones, risks, open questions, and next steps when supported by evidence.
6. **Source preservation:** retain raw source messages by default so memories can be audited and rebuilt.
7. **Relevant delivery:** never send the complete memory store to every assistant.
8. **Easy setup:** provide guided, detect-and-configure installation rather than requiring users to hand-edit configuration files.
9. **Broad coding-assistant coverage:** OpenCode, Claude Code, Codex, and other major coding assistants are first-class product targets.
10. **Honest capability reporting:** distinguish automatic hooks, tool-driven MCP, extension automation, and manual fallback.
11. **Open ownership:** documented export, deletion, backups, and a self-hosting path remain product requirements.
12. **No false security claims:** the initial cloud processes plaintext and is not marketed as E2EE or zero knowledge.

## 3. Why the implementation direction changed

The previous repository made progress on schemas, memory lifecycle operations, deterministic extraction, IndexedDB persistence, local replica synchronization, ciphertext transport, and Protocol V1 research. It did not prove the highest-risk product workflow: real capture in one assistant followed by useful delivery into another.

The local-first design also made remote MCP retrieval difficult and did not satisfy the owner's persistence requirement. ADR-0009 therefore selects cloud-canonical storage and cloud processing for the initial product.

The reset is not a request to discard working domain code. Useful contracts, memory operations, dossier assembly, retrieval, tests, and the React/Hono/Drizzle foundation should be retained where they fit the cloud architecture.

## 4. Initial scope and boundaries

### In scope

- Cloud account and connector authentication
- Idempotent raw conversation ingestion
- Cloud extraction and consolidation
- Structured memories, evidence, revisions, and project dossiers
- Full-text plus vector retrieval
- Token-budgeted context delivery
- Automatic Codex and Claude Code integrations
- OpenCode integration in the initial coding-assistant release
- Remote MCP for broad assistant compatibility
- A real cloud-backed dashboard
- CLI-based guided setup for coding assistants
- Browser extension for selected consumer web assistants after the official-hook proof
- Export, backup, restore testing, and deletion

### Deferred

- Public marketing expansion
- Team/shared-memory collaboration
- Enterprise administration and compliance certification
- Mobile background capture claims
- Custom E2EE key hierarchy and recovery phrases
- Multi-device ciphertext synchronization
- Advanced knowledge-graph visualization
- Autonomous actions based on memories
- A separate vector database, Kubernetes, or distributed microservices

## 5. Capability model

Every connector advertises capture and retrieval independently.

| Capability      | Meaning                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| `automatic`     | An official hook, SDK, or authorized extension performs the operation in the normal assistant workflow |
| `tool_based`    | The assistant can invoke an MCP/tool operation, but invocation is not guaranteed for every turn        |
| `session_based` | Context can be supplied at session start or another lifecycle boundary, not necessarily every prompt   |
| `manual`        | The user explicitly imports, pastes, shares, or copies content                                         |
| `unknown`       | The surface has not been implemented and verified                                                      |
| `unsupported`   | The required operation is not exposed through an accepted integration path                             |

Connector UI must show these states in plain language. A remote MCP connection alone must never be labeled “automatically capturing all conversations.”

## 6. System architecture

```text
┌─────────────────────────────────────────────────────────────┐
│ Assistant surfaces                                          │
│ Codex · Claude Code · OpenCode · Cursor · Gemini/Antigravity │
│ ChatGPT · Claude · Gemini · IDE agents · custom applications │
└──────┬──────────┬──────────┬──────────┬──────────┬──────────┘
       │ Hooks    │ MCP      │ Plugins  │ Extension│ SDK/import
       ▼          ▼          ▼          ▼          ▼
┌─────────────────────────────────────────────────────────────┐
│ NEURON connector gateway                                    │
│ Authentication · normalization · idempotency · policy        │
│ Provider-specific request/response adaptation                │
└──────────────────────────────┬──────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ Durable cloud ingestion                                     │
│ Store raw event + receipt in one transaction → acknowledge   │
│ Queue extraction only after durable persistence              │
└──────────────────────────────┬──────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ Memory processing                                           │
│ Turn extraction → evidence → revisions → embeddings          │
│ Periodic consolidation → dedupe/conflicts → dossier rebuild  │
└──────────────────────────────┬──────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ Canonical cloud memory                                      │
│ Conversations · messages · memories · revisions · evidence   │
│ Projects · dossiers · jobs · indexes · connector/audit state │
└──────────────────────────────┬──────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ Context delivery                                            │
│ Query/project → hybrid retrieval → policy/time filters       │
│ → ranking → token-budgeted packet with provenance            │
└──────┬──────────┬──────────┬──────────┬──────────┬──────────┘
       ▼          ▼          ▼          ▼          ▼
   Hook context  MCP tools  Extension  SDK       Dashboard
```

## 7. Coding-assistant integration strategy

NEURON's coding-assistant goal is broad: a user should be able to install NEURON, sign in once, select their assistant, and receive a working connector appropriate to that assistant's actual APIs.

### Initial fully automatic proof

1. **OpenAI Codex:** official lifecycle hooks for prompt capture, response capture, and `additionalContext` delivery.
2. **Claude Code:** official command/HTTP/plugin hooks for capture and `additionalContext` delivery.
3. **OpenCode:** official plugin system and lifecycle hooks; implement and verify immediately after the first two-assistant proof. OpenCode is required for the initial coding-assistant release, not an optional distant integration.

### Next major coding-assistant adapters

The following are explicit coverage goals, not current compatibility claims:

- Cursor
- Gemini CLI and the currently supported Antigravity surfaces
- GitHub Copilot coding surfaces in VS Code, CLI, and supported agent workflows
- Cline
- Roo Code
- Continue
- Windsurf
- Zed
- Aider
- JetBrains AI Assistant/Junie
- Amazon Q Developer
- Sourcegraph coding assistants
- Other actively used coding agents with official plugin, hook, MCP, SDK, or extension surfaces

Each gets a capability record for its specific surface. Support in a CLI does not imply support in the related web, IDE, cloud, or mobile product.

### Adapter selection order

1. Official lifecycle hooks
2. Official plugin/extension API
3. Remote or local MCP
4. Official SDK or headless CLI instrumentation
5. Authorized IDE/browser extension
6. Import/share/paste and context-copy fallback

### Installation experience

Provide one entry point:

```bash
npx @neuron/cli setup
```

The installer should:

1. Open browser-based sign-in/device authorization.
2. Detect installed assistants and supported surfaces.
3. Explain the capabilities available for each detected surface.
4. Install or update the selected plugin, hooks, MCP configuration, or SDK wrapper.
5. Keep credentials out of project repositories.
6. Run a synthetic capture and retrieval check.
7. Print the resulting capture/retrieval status and next action.

Manual configuration remains an advanced fallback, not the default onboarding.

## 8. Cloud data model

The initial PostgreSQL model includes the following conceptual tables. Physical naming and migrations may evolve, but their responsibilities must remain separate.

### Identity and connector control

- Accounts and Better Auth-owned identity tables
- OAuth clients, tokens, consents, and device authorization state
- Connector registrations
- Connector capability declarations and verification dates
- Connector status, scopes, and revocation

### Source layer

- Conversations
- Source messages
- Source attachments or object references when needed
- Ingestion receipts and provider-scoped idempotency keys
- Import archives and extraction-run lineage

### Memory layer

- Projects
- Project/conversation links
- Memories
- Immutable memory revisions
- Memory evidence linking revisions to source messages and excerpts
- Memory relationships, including supersedes, contradicts, supports, and related
- Lifecycle, sensitivity, epistemic status, confidence, and temporal validity

### Processing and retrieval

- Extraction runs with model/prompt/schema versions
- Durable processing jobs and retry state
- Full-text indexes and vector embeddings
- Derived project dossier snapshots that can be rebuilt from underlying records
- Context requests and delivery records

### Ownership and operations

- Export jobs and open-format archives
- Retention and deletion records
- Minimal audit events that do not duplicate plaintext memory into logs

## 9. Ingestion pipeline

### Durable capture

1. Authenticate the account and connector.
2. Validate the provider-specific envelope and normalize it.
3. Begin a database transaction.
4. Store the source conversation/message and provider-scoped idempotency record.
5. Queue or schedule extraction in a transactionally consistent way.
6. Commit and return the ingestion receipt.
7. Only then display “Saved” to the user.

A model outage, extraction timeout, or embedding failure must not lose raw source data.

### Offline behavior

- Connectors keep only a bounded pending outbox.
- Pending events are visibly distinct from cloud-acknowledged events.
- Retries use the same provider/event idempotency identity.
- Assistant operation should fail open when NEURON is unavailable unless the user explicitly selects strict mode.
- The cloud remains authoritative; reconnecting reconciles the outbox without creating duplicates.

## 10. Memory intelligence

### Fast turn extraction

After a completed turn or captured batch:

- Extract atomic durable claims and project updates.
- Attach source-message IDs and supporting excerpts.
- Distinguish explicit statements, imported evidence, inferences, and user confirmations.
- Assign sensitivity and confidence.
- Respect temporal qualifiers.
- Link to a project using connector evidence before model inference.
- Generate or update embeddings.

### Periodic consolidation

After several turns, session completion, or an explicit rebuild:

- Deduplicate equivalent claims.
- Preserve all supporting evidence.
- Detect material contradictions instead of silently choosing one.
- Mark superseded or stale records while preserving history.
- Rebuild the detailed project dossier.
- Keep extraction model, prompt, and schema versions for reproducibility.

### Project association priority

1. Explicit user selection or mapping
2. Connector-provided project ID
3. Repository root, Git remote, workspace, or working directory
4. Provider conversation/project identifier
5. Model suggestion with review when confidence is insufficient

## 11. Retrieval and context delivery

Use PostgreSQL full-text search and `pgvector` for initial hybrid retrieval. A separate vector service is not required.

Ranking considers:

- Query relevance
- Project/repository match
- Recency and temporal validity
- Confidence and epistemic status
- Lifecycle state
- Connector permissions and sensitivity policy
- Context redundancy and token cost

Recent captured source messages may supplement structured memory when extraction is still pending, so immediate assistant-to-assistant switching does not create an avoidable continuity gap.

The context packet contains only the minimum useful records, with memory/revision identifiers and provenance. Delivery records identify the connector, timestamp, query/project context, memory IDs, and approximate token count without unnecessarily logging full packets.

## 12. Remote MCP

The hosted MCP endpoint uses the same cloud memory and authorization system as every other connector.

Initial tools should remain small and predictable:

- `memory_search`
- `memory_get_context`
- `memory_remember`
- `project_get_dossier`

Resources and client-specific skills/instructions may improve discovery and tool use. They do not convert MCP into guaranteed conversation monitoring.

Better Auth's MCP/OAuth direction and device authorization support are the initial authentication choice. Verify client-specific OAuth profiles and transport versions during implementation rather than assuming identical behavior.

## 13. Browser extension and import fallbacks

After the official-hook and MCP paths work, build the WXT browser extension for the owner's highest-priority consumer assistants.

The extension provides:

- Authorized visible-message capture
- Offline outbox and cloud acknowledgement state
- Prompt reading and context preview
- Composer insertion without automatic submission
- Manual recapture
- Per-site pause and minimal host permissions
- Paste/import and context-copy fallback

Browser adapters are provider-specific and must be tested against recorded synthetic fixtures and real manually authorized sessions. They are not universal DOM scrapers and must not use private provider APIs or session credentials.

## 14. Dashboard and user experience

Replace static preview dashboards with real cloud state.

### Home

- Actual connector/capture status
- Recent source conversations and memory updates
- Processing failures requiring action
- Global search

### Projects

- Detailed dossier
- Current state, architecture, decisions, constraints, risks, and next steps
- Source conversations and evidence
- Revision history and related assistants

### Memories

- Search and filters
- Evidence drawer with original source messages
- Edit, correct, archive, and delete
- Confidence, sensitivity, epistemic status, and history

### Connections

- Separate capture and retrieval states
- Automatic versus tool-based versus manual capability labels
- Guided setup, test, pause, reconnect, and revoke actions

### Context activity

- Requesting assistant and project
- Delivered memory IDs and approximate size
- Delivery mechanism and outcome

### Settings

- Model and capture policy
- Retention and connector permissions
- Export, deletion, and backup status

The existing warm-neutral and deliberate yellow identity can remain. The redesign should prioritize working controls, evidence, search, and project state over decorative cards, marketing sections, fake account controls, or simulated setup.

## 15. Initial implementation stack

- TypeScript and pnpm workspaces
- Hono on Node.js for cloud API and MCP endpoint
- A background worker built from the same codebase
- React/Vite dashboard, initially served by the same deployment where practical
- Better Auth for account, OAuth/MCP, and device authorization flows
- Neon PostgreSQL and Drizzle migrations
- PostgreSQL full-text search and `pgvector`
- Zod-validated structured model output
- A provider-neutral model gateway with server-managed initial credentials
- WXT for browser connectors
- Vitest, integration tests against PostgreSQL, and real-client verification

Avoid initially: Redis, a separate vector database, Kubernetes, multiple backend services, and Cloudflare-specific dependencies in domain packages.

## 16. Execution milestones

### Milestone 1 — Cloud walking skeleton

- Canonical schema and migrations
- Better Auth integration
- Durable idempotent ingestion
- Raw source-message persistence
- Cloud model-backed structured extraction
- Memory, evidence, and revision storage
- Hybrid retrieval and context API
- Minimal real dashboard
- PostgreSQL integration tests

### Milestone 2 — Automatic coding-assistant proof

- Shared lifecycle-event normalizer
- Codex connector
- Claude Code connector
- `npx @neuron/cli setup`
- Device authorization and connector health
- Real Codex → Claude Code memory-continuity test

### Milestone 3 — OpenCode and remote MCP

- OpenCode plugin integration and verification
- OAuth-protected hosted MCP server
- Initial memory/project tools
- MCP Inspector and real-client tests
- Guided ChatGPT, Claude, Cursor, and other verified MCP setup

### Milestone 4 — Major coding-assistant expansion

- Cursor capability-complete adapter
- Gemini CLI/Antigravity adapter after current-runtime verification
- GitHub Copilot surfaces
- Cline, Roo Code, Continue, Windsurf, Zed, and Aider
- JetBrains/Junie, Amazon Q, Sourcegraph, and other adapters prioritized by user demand and verified APIs
- SDK/headless middleware where it provides more reliability than UI automation

### Milestone 5 — Consumer browser assistants

- ChatGPT browser adapter
- Claude browser adapter
- Other high-priority web assistants
- Import existing provider export archives
- Full offline/retry and selector-failure recovery

### Milestone 6 — Public-product readiness

- Polished dashboard and onboarding
- Backup/restore verification
- Retention and permanent deletion workflows
- Accessibility and performance validation
- Operational and security review
- Public plugin/extension submissions
- Quotas and billing only when needed

## 17. Initial acceptance criteria

The personal cloud MVP is successful when all of the following are demonstrated:

1. A real conversation in Assistant A is captured automatically and stored in the cloud.
2. Raw messages and detailed source-linked memories survive connector/browser reinstallation.
3. Assistant B receives relevant context automatically through an official lifecycle mechanism.
4. The context includes architecture, decisions, current state, constraints, and open work when present in the source.
5. The user does not invoke a memory tool or copy a dossier manually in the automatic proof.
6. Duplicate delivery and retries do not create duplicate source events or memories.
7. Extraction failure does not lose raw source events.
8. Cloud failure does not silently report local pending data as saved.
9. Memory can be searched, inspected, corrected, exported, and deleted.
10. OpenCode works through its verified adapter in the initial coding-assistant release.
11. Remote MCP works in at least one additional major assistant.
12. Cross-account access tests deny unauthorized data access.
13. No plaintext memory, source conversation, token, key, or full context packet appears in operational logs.
14. Backup restoration is tested rather than assumed.
15. Capability labels accurately distinguish automatic, tool-based, session-based, manual, unknown, and unsupported behavior.

## 18. Product truth

The technical goal is broad assistant coverage, but there is no honest promise of identical automatic behavior in every assistant. NEURON's universal element is the open cloud memory and connector contract. Automation is provided wherever official hooks, plugins, SDKs, or authorized extensions make it possible; MCP and explicit fallbacks cover other environments.

This is the fastest credible path to a useful product and a sustainable path to supporting OpenCode, Claude Code, and the wider AI coding-assistant ecosystem without making false compatibility claims.
