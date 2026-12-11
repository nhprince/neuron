# ADR-0009: Cloud-canonical memory and capability-specific connectors

- **Status:** Accepted
- **Date:** 2026-12-11
- **Owners:** NEURON maintainers
- **Supersedes for the initial product:** the trusted-client-only processing sequence in ADR-0005 and the Workers-first deployment sequence in ADR-0004
- **Preserves for possible future work:** the Protocol V1 research in ADR-0007; it is paused, not presented as implemented security

## Context

NEURON's goal is durable, portable memory across AI assistants. The repository initially selected a trusted-client architecture in which plaintext extraction, indexing, retrieval, and key operations would happen on a user-controlled device and the cloud would store ciphertext only.

That direction created three practical problems for the first product:

1. A remote MCP client could not retrieve locally decrypted context without a local bridge or another trusted runtime.
2. A local-only canonical store did not satisfy the owner's requirement that memory survive device loss, browser-profile loss, reinstallation, and movement between machines.
3. Protocol, synchronization, and recovery work was advancing before a real conversation had completed the capture-to-cross-assistant-retrieval loop.

The owner has explicitly prioritized a working, easy-to-install cloud product for personal use first. Complex cryptographic protocols and a possible future end-to-end encrypted mode are deferred.

## Decision

### 1. The cloud is the canonical memory system

The managed NEURON cloud stores the authoritative copy of:

- Source conversations and messages
- Structured memories and immutable revisions
- Evidence and provenance
- Projects and project dossiers
- Memory relationships and temporal state
- Search and vector indexes
- Extraction runs and processing jobs
- Connector registrations and capability state
- Context-delivery and audit metadata
- Export, retention, and deletion state

Local devices may hold authentication tokens, short-lived caches, and a bounded offline outbox. They must not be the only durable copy of captured memory. An ingestion event is considered durable only after the cloud acknowledges its transactional persistence.

### 2. The initial cloud performs plaintext memory processing

The initial managed service performs extraction, indexing, semantic retrieval, dossier assembly, backup, and context delivery in the cloud. It therefore has technical access to plaintext memory while providing the service.

The initial product must not claim end-to-end encryption, zero-knowledge operation, or that the operator cannot read stored memory. It uses conventional cloud protections instead:

- TLS in transit
- Provider-managed encryption at rest
- Authentication and scoped connector authorization
- Tenant isolation and authorization tests
- Secret management
- Rate limits and abuse controls
- No plaintext memory, source conversations, keys, tokens, recovery material, or full context packets in operational logs
- Export, deletion, backup, and tested restore procedures

Basic service security is required from the first deployed version. Only the custom vault key hierarchy, recovery phrases, HPKE enrollment, and related E2EE work are deferred.

### 3. Use the best supported connector for each assistant surface

There is no single universal conversation-capture protocol. NEURON uses one normalized cloud backend with independently verified adapters, in this preference order:

1. Official lifecycle hooks or plugin APIs
2. Official remote or local MCP support
3. Official SDK/headless-client instrumentation
4. Authorized IDE or browser extensions
5. Explicit import, share, paste, and context-copy fallbacks

Capture and retrieval capabilities are reported separately. MCP tool availability is not described as automatic whole-conversation capture.

The initial fully automatic proof targets OpenAI Codex and Claude Code. OpenCode is a required initial coding-assistant integration immediately after the first proof. Cursor, Gemini CLI/Antigravity, GitHub Copilot surfaces, Cline, Roo Code, Continue, Windsurf, Zed, Aider, JetBrains AI/Junie, Amazon Q Developer, Sourcegraph assistants, and other major coding assistants follow a documented capability-verification and adapter rollout process.

### 4. Start with a portable Node cloud runtime

The first production API and background worker run on Node.js from the existing portable Hono/Docker foundation. Neon PostgreSQL is canonical, with Drizzle migrations, PostgreSQL full-text search, and `pgvector` for initial hybrid retrieval.

Cloudflare Workers remains a possible future edge/static deployment adapter. It is not a prerequisite for the first production release. Cloudflare R2 remains disallowed until the owner explicitly resolves its billing/payment-verification restriction.

### 5. One account and authorization system serves every connector

Better Auth is the initial application-auth and OAuth provider direction. Its MCP/OAuth capabilities and device authorization flow are intended to serve:

- Dashboard sessions
- Remote MCP clients
- CLI and hook setup
- Browser-extension sign-in
- Connector revocation

A shared `npx @neuron/cli setup` experience should detect supported coding assistants, guide authentication, install the appropriate connector, and verify capture and retrieval.

## Consequences

### Positive

- Memory survives device and browser-profile replacement once cloud ingestion is acknowledged.
- Remote MCP clients can use the same memory service without a local decryption bridge.
- Official coding-agent hooks can provide genuinely automatic capture and context injection.
- A single cloud retrieval and policy implementation avoids divergent local replicas.
- The first useful product can ship without implementing a custom cryptographic protocol.
- Raw cloud sources allow extraction improvements and dossier rebuilds.

### Negative and accepted trade-offs

- The NEURON service and its operators can technically access plaintext memory under the initial architecture.
- A future E2EE mode is a separate architecture, not a configuration switch or simple encryption upgrade.
- Authentication, tenant isolation, backups, and operational security are required immediately.
- DOM-based browser connectors remain fragile and provider-specific.
- MCP-only clients generally provide tool-driven rather than guaranteed automatic behavior.
- Cloud processing introduces model-inference and infrastructure cost.

## Future E2EE boundary

ADR-0007 and the Protocol V1 documents remain research artifacts for a possible future trusted-client mode. They must not be described as production protection for the cloud-first product. Reintroducing E2EE requires a new architecture review covering where extraction, indexing, retrieval, connector execution, backup, and recovery occur.

## Alternatives considered

- **Local-only canonical storage:** rejected because it does not satisfy device-independent persistence.
- **Implement E2EE before proving the product loop:** rejected for the initial release because it blocks the simplest remote integrations and delays the core product proof.
- **MCP only:** rejected because MCP alone does not guarantee automatic capture or retrieval.
- **Browser extension only:** rejected because it misses CLI/IDE agents and is fragile across provider UI changes.
- **Outsource the canonical memory model to a hosted memory vendor:** rejected to preserve open schemas, exportability, self-hosting, and provider neutrality.

## Implementation reference

The detailed execution plan is `docs/product/CLOUD_FIRST_MASTER_PLAN.md`. Verified and planned integration paths are tracked in `docs/architecture/CONNECTOR_STRATEGY.md`.
