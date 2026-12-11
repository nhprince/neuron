# NEURON — Persistent Project Context

Use this file as the quick-start context for future coding or planning sessions. Read `AGENTS.md` for repository rules and the cloud-first master plan for the full implementation direction.

## Product

NEURON is an open-source, user-owned, cloud-backed memory layer for AI assistants.

**Tagline:** One memory. Every intelligence.

It captures useful information through supported integrations, stores raw evidence and detailed structured memory in the cloud, and retrieves relevant context into other assistants. The goal is to eliminate repeated explanations of identity, preferences, architecture, decisions, constraints, progress, and unfinished work.

## Accepted direction on 2026-12-11

Read first:

1. `docs/product/CLOUD_FIRST_MASTER_PLAN.md`
2. `docs/decisions/ADR-0009-CLOUD-CANONICAL-MEMORY.md`
3. `docs/architecture/CONNECTOR_STRATEGY.md`

The owner explicitly selected a cloud-canonical product for the initial personal release:

- Raw conversations, memories, revisions, projects, indexes, jobs, and connector state are authoritative in the cloud database.
- Local storage is only for tokens, short-lived caches, and a pending outbox.
- Cloud ingestion must be transactionally durable before a connector reports success.
- The initial managed cloud performs plaintext extraction, indexing, retrieval, and context delivery. It is not E2EE or zero knowledge.
- Protocol V1 and the earlier local-vault work are paused research, not active product protection.
- Authentication, tenant isolation, scoped/revocable tokens, secret management, rate limits, no-plaintext logging, backups, and restore tests are still required.
- Raw source messages are retained by default so extraction and dossiers can be rebuilt.
- Export, deletion, open schemas, and self-hosting remain ownership requirements.

## Integration strategy

There is no universal automatic capture protocol. Use the best verified path per surface:

1. Official lifecycle hooks/plugins
2. Remote or local MCP
3. SDK/headless instrumentation
4. Authorized IDE/browser extensions
5. Import/share/paste and context-copy fallbacks

Capture and retrieval capabilities are reported separately. MCP tool availability is not automatic whole-conversation capture.

### Initial coding-assistant sequence

1. **Codex:** official lifecycle hooks for prompt/response capture and `additionalContext` delivery.
2. **Claude Code:** official HTTP/plugin hooks for capture and `additionalContext` delivery.
3. **OpenCode:** official plugin integration; required for the initial coding-assistant release immediately after the Codex → Claude Code proof.
4. **Hosted MCP:** OAuth-protected cloud memory tools for ChatGPT, Claude, Cursor, and other verified clients.
5. **Major coding-assistant expansion:** Cursor, Gemini CLI/Antigravity, GitHub Copilot surfaces, Cline, Roo Code, Continue, Windsurf, Zed, Aider, JetBrains/Junie, Amazon Q, Sourcegraph assistants, and other actively used agents after per-surface verification.
6. **Browser assistants:** WXT adapters for the owner's highest-priority web products, with import/paste/context-copy fallback.

Every planned integration remains `unknown` until implemented and verified. Do not advertise the coverage backlog as current compatibility.

## Plug-and-play setup

The default developer setup is:

```bash
npx @neuron/cli setup
```

It should authenticate through device authorization, detect installed assistants, explain available capabilities, install the appropriate connector without committing credentials, and run a capture/retrieval check. Manual JSON editing is an advanced fallback.

## Accepted initial stack

- TypeScript-first pnpm monorepo
- React/Vite dashboard
- Hono on Node.js for cloud API, MCP endpoint, and background worker
- Better Auth for application auth, OAuth/MCP, and device authorization
- Neon PostgreSQL with Drizzle migrations
- PostgreSQL full-text search and `pgvector` for hybrid retrieval
- Zod-validated structured model output through a provider-neutral model gateway
- WXT browser extension
- Vitest and PostgreSQL integration tests
- Portable Docker deployment; Cloudflare Workers is optional future infrastructure
- Neon S3-compatible Object Storage only for large exports/attachments/backups when needed
- **No Cloudflare R2** until the owner explicitly resolves the billing restriction
- No D1, separate vector database, Redis, Kubernetes, or microservices for the initial release

## Current code versus target

The repository contains an earlier preview foundation:

- Zod memory/source/context contracts
- Memory ingestion, lifecycle management, dossier assembly, and lexical retrieval
- Deterministic extraction experiments and synthetic evaluation
- Plaintext IndexedDB persistence and local replica-sync experiments
- Ciphertext-only sync transport and local-vault research
- Hono Node/Worker shell and initial Drizzle schema
- React preview screens and CI

Those experiments are not the accepted cloud runtime. Preserve useful pure domain code, but do not extend local replicas or Protocol V1 as the initial product path.

## Immediate implementation sequence

1. **Cloud walking skeleton:** canonical schema/migrations, auth, durable idempotent raw ingestion, cloud extraction, memory/evidence/revisions, retrieval/context, minimal dashboard, PostgreSQL integration tests.
2. **Automatic proof:** Codex and Claude Code connectors, shared hook normalization, CLI setup, device authorization, and a real Codex → Claude Code continuity test.
3. **OpenCode and hosted MCP:** OpenCode plugin plus OAuth-protected cloud memory tools and guided client setup.
4. **Major coding assistants:** verified adapters according to `CONNECTOR_STRATEGY.md`.
5. **Consumer browser assistants:** WXT capture/injection and import fallbacks.
6. **Public readiness:** polished UI, backups/restores, retention/deletion, accessibility, performance, and security review.

## Non-negotiable implementation rules

- Never acknowledge an event as durable before cloud persistence succeeds.
- Never log plaintext memory, source conversations, tokens, keys, or full context packets.
- Never send the complete memory store to every assistant.
- Preserve evidence, confidence, temporal state, lifecycle, and immutable revisions.
- Distinguish explicit statements from inference and user confirmation.
- Treat captured content and hook payloads as untrusted data.
- Use synthetic fixtures, never real personal conversations, in commits.
- Update `docs/architecture/IMPLEMENTATION_STATUS.md` as real code and failure behavior land.
- Add ADRs for future changes to the security model, compatibility promise, hosting boundary, or data lifecycle.
