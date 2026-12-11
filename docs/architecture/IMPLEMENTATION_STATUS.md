# NEURON — Implementation Status

Updated: 2026-12-11

This page distinguishes verified code from the accepted implementation plan. The source of truth for the target is `docs/product/CLOUD_FIRST_MASTER_PLAN.md`; ADR-0009 records the cloud-first reset.

## Current verified repository foundation

The following code exists from the earlier preview architecture:

| Area                              | Verified state                                                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Workspace                         | TypeScript/pnpm monorepo with strict checks                                                                                                |
| Contracts                         | Zod memory, source-event, context, and sync schemas                                                                                        |
| Memory core                       | Idempotent ingestion, evidence validation, lifecycle management, dossier assembly, lexical retrieval/context packing                       |
| Extraction experiments            | Rule-based and structure-first deterministic extractors with synthetic tests                                                               |
| Preview persistence               | Plaintext IndexedDB repository and local replica experiments; not the target architecture                                                  |
| Sync experiments                  | In-memory ciphertext transport and plaintext local-replica synchronization; not cloud-canonical memory                                     |
| Local-vault research              | Injected cipher boundary, ciphertext IndexedDB adapter, Protocol V1 vectors; no production cipher and paused for the initial cloud product |
| API                               | Hono Node/Worker shell and in-memory transport routes                                                                                      |
| Database                          | Initial Drizzle ciphertext-sync schema; no applied migrations or Neon connection                                                           |
| Frontend                          | React preview over synthetic/local records; not the cloud dashboard                                                                        |
| Validation before the cloud reset | 166 tests in 15 files, typecheck, build, and formatting passed locally                                                                     |

## Accepted implementation now in progress

### Milestone 1 — Cloud walking skeleton

- [ ] Canonical cloud schema and Drizzle migrations
- [ ] Better Auth application authentication
- [ ] Scoped connector identity and authorization
- [ ] Transactional provider-scoped idempotent raw ingestion
- [ ] Source conversation/message persistence before acknowledgement
- [ ] Durable extraction jobs and model gateway
- [ ] Structured memories, immutable revisions, and evidence
- [ ] Full-text/`pgvector` hybrid retrieval
- [ ] Context-delivery API and audit metadata
- [ ] Minimal cloud-backed dashboard
- [ ] PostgreSQL integration and tenant-isolation tests

### Milestone 2 — Automatic coding-assistant proof

- [ ] Codex lifecycle-hook connector
- [ ] Claude Code HTTP/plugin-hook connector
- [ ] `npx @neuron/cli setup`
- [ ] Device authorization
- [ ] Real Codex → Claude Code automatic continuity test

### Milestone 3 — OpenCode and hosted MCP

- [ ] OpenCode plugin adapter verified against a pinned current API
- [ ] OAuth-protected hosted MCP server
- [ ] Memory search/context/remember and project dossier tools
- [ ] Guided setup and real-client MCP tests

### Later integration register

Cursor, Gemini CLI/Antigravity, GitHub Copilot surfaces, Cline, Roo Code, Continue, Windsurf, Zed, Aider, JetBrains/Junie, Amazon Q, Sourcegraph assistants, consumer browser adapters, SDK middleware, and import fallbacks are planned/unknown until individually implemented and verified. See `docs/architecture/CONNECTOR_STRATEGY.md`.

## Explicitly not current product capabilities

- Cloud-canonical memory
- Real assistant capture or context injection
- Production authentication or connector authorization
- Applied PostgreSQL migrations or deployed Neon infrastructure
- Model-backed cloud extraction
- Semantic/vector retrieval
- Hosted MCP
- Codex, Claude Code, OpenCode, or other provider compatibility
- Export/backup/restore
- E2EE, zero knowledge, production vault encryption, or security certification

## Completion standard

A feature is complete only when implementation, tests, real failure behavior, and relevant real-client verification exist. A plan, schema, interface, mockup, or synthetic preview alone does not make it supported.
