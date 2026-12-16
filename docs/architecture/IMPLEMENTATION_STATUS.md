# NEURON — Implementation Status

Updated: 2026-12-14

This page distinguishes verified code from the accepted implementation plan. The source of truth for the target is `docs/product/CLOUD_FIRST_MASTER_PLAN.md`; ADR-0009 records the cloud-first reset.

## Current verified repository foundation

The following code exists from the earlier preview architecture:

| Area                                | Verified state                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Workspace                           | TypeScript/pnpm monorepo with strict checks                                                                                                |
| Contracts                           | Zod memory, source-event, context, and sync schemas                                                                                        |
| Memory core                         | Idempotent ingestion, evidence validation, lifecycle management, dossier assembly, lexical retrieval/context packing                       |
| Extraction experiments              | Rule-based and structure-first deterministic extractors with synthetic tests                                                               |
| Preview persistence                 | Plaintext IndexedDB repository and local replica experiments; not the target architecture                                                  |
| Sync experiments                    | In-memory ciphertext transport and plaintext local-replica synchronization; not cloud-canonical memory                                     |
| Local-vault research                | Injected cipher boundary, ciphertext IndexedDB adapter, Protocol V1 vectors; no production cipher and paused for the initial cloud product |
| API                                 | Hono Node/Worker shell and in-memory transport routes                                                                                      |
| Database                            | Initial Drizzle ciphertext-sync schema; no applied migrations or Neon connection                                                           |
| Frontend                            | React preview over synthetic/local records; not the cloud dashboard                                                                        |
| Validation before the cloud reset   | 166 tests in 15 files, typecheck, build, and formatting passed locally                                                                     |
| Validation after backup and restore | 234 tests in 31 files, including secret exclusion, clean restore, idempotency, and cross-account rejection                                 |

## Accepted implementation now in progress

### Milestone 1 — Cloud walking skeleton

- [x] Canonical cloud schema and reviewed Drizzle migrations (12 tables)
- [x] Better Auth email/password application authentication and dashboard sessions
- [ ] Social login, OAuth device flow, and hosted-MCP authorization
- [x] Database-level connector identity/status verification for ingestion
- [x] Scoped, hashed, revocable connector credentials and tenant-scoped API middleware
- [x] Authenticated dashboard connector registration/listing/revocation
- [x] Authenticated `/v1/ingest` with account/connector identity derived from credentials
- [x] Transactional provider/account/connector-scoped idempotent raw ingestion
- [x] Source conversation/message persistence before acknowledgement
- [x] Transactional extraction-job outbox
- [x] Provider-neutral model gateway and OpenAI-compatible production adapter
- [x] Transactional asynchronous extraction worker with retries and stale-lease recovery
- [ ] Live model-provider verification and extraction quality evaluation on the cloud path
- [x] Schema for structured memories, immutable revisions, and evidence
- [x] Atomic memory/revision/evidence writes with extraction-run and job completion
- [ ] Memory consolidation, deduplication, and contradiction handling
- [x] Lexical relevance, project/sensitivity/epistemic filtering, and token-budgeted context packets
- [x] Recent project-source fallback with credential-shaped content exclusion
- [x] Project dossier API and context-delivery audit metadata
- [ ] PostgreSQL full-text/`pgvector` indexing and semantic retrieval
- [x] Cloud-backed Overview, Projects, Memory Library/evidence, Project Dossier, Connections, and Context Activity
- [x] Migration-backed PGlite ingestion, rollback, idempotency, and account/connector-scope tests
- [x] Better Auth migration and cloud API tests covering scopes, revocation, and cross-account isolation
- [x] Eight extraction-worker tests covering atomic writes, retries, stale recovery, rollback, evidence, and lock enforcement
- [x] Seven context/dossier tests covering filters, budgets, raw fallback, missing projects, audits, and `context:read`
- [x] Four coding-hook tests including the synthetic Codex → Claude Code proof, scopes, mismatch handling, and empty stops
- [x] Five CLI tests covering idempotent installation, credential forwarding, and fail-open behavior
- [x] OpenCode cloud-hook, V2 plugin, and V2 installer tests, with the coding-hook suite expanded to five tests and three additional tests in each OpenCode area
- [x] Five hosted MCP tests covering OAuth challenge/discovery, full PKCE/token flow, authorized tools, signed consent details, and missing write scope
- [x] Signed consent-details, tamper-rejection, session-enforcement, and browser redirect tests
- [x] Four dashboard API tests and two cloud client tests covering real state, filters, evidence, activity, and account isolation
- [x] Three rate-limit tests and two SPA/static-hosting tests
- [x] Three backup/restore tests covering open data, secret exclusion, clean restore, idempotency, and account isolation
- [x] Single-process rate limits with HTTP 429, Retry-After, and trusted-proxy controls
- [x] Unified dashboard/API container with production dist exports and SPA fallback
- [x] Open-format cloud backup and idempotent restore with secret exclusion and paused connectors
- [ ] Shared multi-instance rate limiting and managed-PostgreSQL deployment/connectivity checks

The implementation now includes canonical ingestion, Better Auth/Hono integration, scoped connector credentials, authenticated `/v1/ingest`, a provider-neutral model boundary, an OpenAI-compatible structured-output adapter, and a transactional extraction worker. Memory/revision/evidence writes, extraction-run completion, and job completion are atomic. Plaintext connector secrets are returned once and only SHA-256 hashes are stored. Lexical context packets, project dossiers, recent-source fallback, and delivery audits are implemented. Codex and Claude Code hook APIs plus initial CLI setup are implemented and synthetically verified. OpenCode V2 prompt/context/idle-response integration and CLI installation are also implemented with synthetic tests. Hosted MCP with OAuth and four memory/project tools is implemented, including a real authorization-code/token test flow. Production sign-in/consent pages, signed-query verification, and the real cloud-backed dashboard are implemented. Single-process rate limits, SPA hosting, the unified container, and open-format backup/idempotent restore are implemented. Live model-provider verification, real MCP client verification, live branded-client verification, consolidation, full-text/vector indexing, OAuth device flow, shared multi-instance rate limiting, and additional provider adapters remain pending.

### Milestone 2 — Automatic coding-assistant proof

- [x] Codex lifecycle-hook API connector and payload validation
- [x] Claude Code lifecycle-hook API connector and payload validation
- [x] Workspace/repository project resolution shared across assistants
- [x] Initial CLI setup, credential storage, and idempotent Codex/Claude Code hook installation
- [x] Fail-open CLI hook runner with scoped credentials and official response forwarding
- [x] Synthetic Codex → Claude Code automatic continuity test through ingestion, extraction, context, and dossier APIs
- [ ] OAuth device authorization and social sign-in
- [ ] Published `npx @neuron/cli setup` package
- [ ] Live branded Codex and Claude Code installation/behavior verification

### Milestone 3 — OpenCode and hosted MCP

- [x] OpenCode V2 plugin adapter against pinned `@opencode/plugin` 2.5.1
- [x] OpenCode prompt capture, context injection, and idle-response capture with synthetic tests
- [x] Non-destructive OpenCode V2 CLI configuration installation
- [ ] Live OpenCode application verification
- [x] OAuth-protected hosted MCP server with stateless 2026-07-28 transport
- [x] Resource-bound JWTs, CIMD/discovery, PKCE authorization-code flow, and read/write scopes
- [x] Memory search/context/remember and project dossier tools
- [x] OAuth challenge, discovery, authorized tool, and missing-write-scope tests
- [x] Production sign-in/consent pages with signed-query verification and approve/deny continuation
- [ ] Real MCP client verification

### Later integration register

Cursor, Gemini CLI/Antigravity, GitHub Copilot surfaces, Cline, Roo Code, Continue, Windsurf, Zed, Aider, JetBrains/Junie, Amazon Q, Sourcegraph assistants, consumer browser adapters, SDK middleware, and import fallbacks are planned/unknown until individually implemented and verified. See `docs/architecture/CONNECTOR_STRATEGY.md`.

## Explicitly not current product capabilities

- Complete cloud memory lifecycle: extraction, consolidation, retrieval, and delivery
- Real assistant capture or context injection
- Deployed production authentication or managed-Neon infrastructure
- Applied migrations outside the test environment
- Live production model-provider verification and memory consolidation
- Semantic/vector retrieval
- Verified third-party hosted MCP client compatibility
- Codex, Claude Code, OpenCode, or other provider compatibility
- Managed scheduled backups and production point-in-time recovery
- E2EE, zero knowledge, production vault encryption, or security certification

## Completion standard

A feature is complete only when implementation, tests, real failure behavior, and relevant real-client verification exist. A plan, schema, interface, mockup, or synthetic preview alone does not make it supported.
