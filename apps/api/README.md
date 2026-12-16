# NEURON Cloud API

The production Node entry point is `src/node.ts`, which mounts `createCloudApp` with Better Auth and the canonical PostgreSQL adapter. `src/app.ts` and `src/worker.ts` retain the earlier preview transport for historical tests/research; Workers is not the initial cloud deployment target.

## Configuration

Copy the root `.env.example` and set at least:

- `DATABASE_URL`
- `BETTER_AUTH_URL`
- `BETTER_AUTH_SECRET` — a new random secret of at least 32 characters
- `BETTER_AUTH_TRUSTED_ORIGINS`
- `AUTH_DISABLE_SIGN_UP` — set `true` after bootstrapping the owner's account on a personal public deployment

Never commit the resulting `.env` or real connector credentials.

## Migrations

Apply both schema families before starting the cloud API:

```bash
pnpm --filter @neuron/db db:migrate
pnpm --filter @neuron/api auth:migrate
```

The first command applies the reviewed canonical Drizzle migrations. The second uses Better Auth's programmatic Kysely migration support for its own user/session/account/verification tables.

## Current routes

- `GET /health` — includes a real database check.
- `GET /v1/capabilities` — reports only implemented cloud capabilities.
- `/api/auth/*` — Better Auth dashboard authentication.
- `GET /v1/account` — ensures the application account for the authenticated dashboard user.
- `POST /v1/connectors` — dashboard-session registration; returns a connector credential once.
- `GET /v1/connectors` — lists only the authenticated account's connectors and no credential hashes.
- `DELETE /v1/connectors/:id` — revokes the connector and all its credentials.
- `POST /v1/ingest` — accepts a source event with `Authorization: Bearer nrn_conn_...` and `capture:write` scope.
- `POST /v1/context` — returns a token-budgeted memory packet and optional recent project sources with `context:read` scope.
- `GET /v1/projects/:id/dossier` — builds a detailed project dossier with `context:read` scope.
- `GET /v1/oauth/consent` — verifies the signed OAuth query and returns safe client/scope details for the consent page.
- `GET /v1/dashboard/overview` — session-scoped real memory/project/connector/extraction counts and recent activity.
- `GET /v1/dashboard/projects` — session-scoped projects and memory totals.
- `GET /v1/dashboard/projects/:id/dossier` — session-scoped project dossier.
- `GET /v1/memories` — session-scoped memory search and filters.
- `GET /v1/memories/:id/evidence` — session-scoped raw source evidence.
- `GET /v1/context-deliveries` — session-scoped delivery metadata without full packets.
- `GET /v1/backup` — downloads an open JSON cloud backup.
- `POST /v1/backup/restore` — idempotently restores the signed-in account's backup without overwriting existing records.
- `POST /v1/hooks/codex/user-prompt-submit` — Codex prompt capture plus context injection; requires both scopes.
- `POST /v1/hooks/codex/stop` — Codex response capture with `capture:write`.
- `POST /v1/hooks/claude-code/user-prompt-submit` — Claude Code prompt capture plus context injection; requires both scopes.
- `POST /v1/hooks/claude-code/stop` — Claude Code response capture with `capture:write`.
- `POST /v1/hooks/opencode/user-prompt-submit` — OpenCode prompt capture plus context injection; requires both scopes.
- `POST /v1/hooks/opencode/stop` — OpenCode response capture with `capture:write`.

Dashboard ownership comes from the Better Auth session. Ingestion ownership comes from the hashed connector credential. Account and connector IDs are never accepted from untrusted request bodies.

Connector plaintext secrets are generated with Node's CSPRNG, returned once, and stored only as SHA-256 hashes. Connector registration initially leaves capture/retrieval capabilities `unknown` until a real adapter verifies them.

## Extraction worker

Configure `OPENAI_API_KEY` and `EXTRACTION_MODEL`, then run the separate worker process:

```bash
pnpm --filter @neuron/api dev:worker
```

The worker claims pending extraction jobs transactionally, calls the provider-neutral `MemoryModelGateway`, and validates structured output with Zod. `OpenAiMemoryModelGateway` is the initial production adapter; a live provider call requires your own configured credentials and has not been performed by the synthetic test suite.

Memory, immutable revisions, evidence, extraction-run completion, and job completion commit atomically. Provider failures use bounded exponential retries, stale worker leases are recoverable, and raw source messages survive terminal extraction failure. Logs contain outcome/error classes only, never source text or model responses.

## Context and dossiers

Context retrieval uses the existing domain ranking and token packer over current cloud revisions. It enforces project, lifecycle, temporal, sensitivity, and epistemic filters. Recent raw sources can supplement extraction still in progress, but only for the requested project; credential-shaped source text is excluded and raw sources share the same total token budget. This is currently lexical/project retrieval, not vector search.

`context_deliveries` stores request metadata, delivered memory/source IDs, token counts, and omissions. It does not duplicate the complete context packet. Project and connector ownership always come from authenticated credentials.

## Backup and restore

`CloudBackupService` exports versioned, account-bound JSON containing projects, connectors, conversations, source messages, conversation/project links, memories, immutable revisions, evidence, context deliveries, and extraction runs. It never exports Better Auth sessions, OAuth tokens, or `connector_credentials` hashes.

Restore validates every record's account, inserts in foreign-key order, ignores conflicts, and never overwrites existing records. Repeating the same restore is a no-op. Restored connectors are paused and require deliberate reactivation; no credential is restored. Extraction jobs are not requeued automatically, so reprocessing remains an explicit operation.

`src/backup.test.ts` verifies open data, secret exclusion, clean restore, idempotency, paused connectors, evidence access, and cross-account rejection.

## Production runtime

The Node entry point can serve the React dashboard and API in one process/container. `WEB_DIST_DIR` enables static assets and SPA fallback for `/`, `/sign-in`, and `/consent`, while API routes keep JSON 404 responses. Production workspace exports resolve compiled `dist` files; development exports continue to use source.

Single-process rate limiting protects auth, ingestion, hooks, context, MCP, and general API routes with HTTP 429 and `Retry-After`. `TRUST_PROXY=true` enables forwarded client IPs only behind a trusted proxy. A multi-instance deployment needs a shared limiter instead.

See `docs/architecture/DEPLOYMENT.md` for unified Docker/Compose builds, migration order, environment variables, optional worker execution, and the live verification checklist.

## Real cloud dashboard

The React Overview, Projects, Memory Library/evidence, Project Dossier, and Connections screens now read canonical cloud state through Better Auth sessions. They no longer use the old synthetic browser preview or local replicas. `CloudDashboardService` provides actual counts, project memory totals, memory filters, source evidence, and delivery metadata without exposing credential hashes or full context packets.

`src/dashboard.test.ts` verifies real counts, project/memory filtering, owner-only evidence, dossiers, delivery activity, session enforcement, and cross-account isolation.

## OAuth sign-in and consent

The React app provides `/sign-in` and `/consent`. Sign-in continues the Better Auth authorization request with credential-bearing requests. The consent endpoint validates the signed OAuth query, requires a session, and returns only safe client/scope details. Approve/deny uses Better Auth's signed consent API and follows its redirect. `mcp.test.ts` verifies valid signed details and rejects tampering or unauthenticated access.

## Hosted MCP

`POST /mcp` serves the stateless MCP 2026-07-28 protocol through the official SDK. Better Auth provides OAuth 2.1 authorization with resource-bound JWT access tokens, CIMD metadata, PKCE, and protected-resource discovery. Other HTTP methods return 405, and unauthenticated requests receive an RFC 9728 challenge.

Current tools:

- `memory_search` — relevant memories with provenance (`mcp:read`).
- `memory_get_context` — bounded untrusted-reference context (`mcp:read`).
- `memory_remember` — explicit idempotent source capture (`mcp:write`).
- `project_get_dossier` — detailed project dossier (`mcp:read`).

OAuth clients map to server-owned `mcp`/`remote` connector records. Tools use the same cloud ingestion, extraction, project resolution, retrieval, and audit paths as lifecycle hooks. MCP tool use is tool-based, not automatic whole-conversation capture.

For compatibility, dynamic client registration is enabled with the `infer` application type and limited `mcp:read`/`mcp:write` scopes; unauthenticated registration must be reviewed with rate limits before public deployment. The React sign-in and consent pages are implemented. Real ChatGPT/Claude/Cursor client verification remains pending.

`src/mcp.test.ts` verifies the OAuth challenge, discovery metadata, non-POST rejection, a real DCR + PKCE + consent + token exchange flow, authorized tool calls, and missing-write-scope behavior.

## Coding-assistant hooks

`@neuron/connectors` validates official Codex, Claude Code, and OpenCode hook payloads and maps them to idempotent cloud source events. Workspace/repository resolution reuses one canonical project across assistants. Prompt events are durably ingested before context retrieval; the current prompt is excluded from its own fallback packet. `additionalContext` is JSON-labelled as untrusted user-owned reference data, and successful stop events return `{}`.

`apps/cli` installs and runs Codex/Claude Code hooks and installs the OpenCode V2 plugin. OpenCode uses `prompt` and `context` hooks plus `session.idle` response capture rather than provider-stream parsing. Synthetic end-to-end tests prove Codex prompt/response capture → extraction → Claude Code context → Claude response capture, plus OpenCode prompt/stop APIs and plugin behavior. Real branded-client verification still needs to be performed with the owner's configured deployment.

## Validation

`src/cloud-app.test.ts` runs canonical migrations and Better Auth migrations against PGlite, then verifies sign-up, sessions, registration, hashed-secret storage, scoped ingestion, duplicate handling, revocation, malformed input, health checks, and cross-account isolation.

```bash
pnpm exec vitest run apps/api/src/cloud-app.test.ts
pnpm exec vitest run apps/api/src/extraction-worker.test.ts
pnpm exec vitest run apps/api/src/cloud-context.test.ts
pnpm exec vitest run apps/api/src/coding-hooks.test.ts
pnpm exec vitest run apps/api/src/mcp.test.ts
pnpm exec vitest run apps/api/src/dashboard.test.ts
pnpm exec vitest run apps/api/src/rate-limit.test.ts
pnpm exec vitest run apps/api/src/cloud-static.test.ts
pnpm exec vitest run apps/api/src/backup.test.ts
```

The worker suite uses deterministic synthetic model gateways to test atomic writes, retries, terminal failure, stale-job recovery, invalid evidence, project-scope safety, rollback, and lock enforcement without any external API key. The context suite covers relevance, sensitivity/epistemic/project filters, token budgets, raw-source fallback, credential exclusion, dossier generation, missing projects, delivery audits, and `context:read` enforcement.

## Still pending

Live model-provider verification, consolidation/deduplication, full-text/`pgvector` indexing, OAuth device flow, shared multi-instance rate limiting, social login, real MCP client verification, and live branded Codex/Claude Code/OpenCode verification. The initial cloud processes plaintext and does not claim E2EE or zero knowledge.
