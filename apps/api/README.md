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

Dashboard ownership comes from the Better Auth session. Ingestion ownership comes from the hashed connector credential. Account and connector IDs are never accepted from untrusted request bodies.

Connector plaintext secrets are generated with Node's CSPRNG, returned once, and stored only as SHA-256 hashes. Connector registration initially leaves capture/retrieval capabilities `unknown` until a real adapter verifies them.

## Extraction worker

Configure `OPENAI_API_KEY` and `EXTRACTION_MODEL`, then run the separate worker process:

```bash
pnpm --filter @neuron/api dev:worker
```

The worker claims pending extraction jobs transactionally, calls the provider-neutral `MemoryModelGateway`, and validates structured output with Zod. `OpenAiMemoryModelGateway` is the initial production adapter; a live provider call requires your own configured credentials and has not been performed by the synthetic test suite.

Memory, immutable revisions, evidence, extraction-run completion, and job completion commit atomically. Provider failures use bounded exponential retries, stale worker leases are recoverable, and raw source messages survive terminal extraction failure. Logs contain outcome/error classes only, never source text or model responses.

## Validation

`src/cloud-app.test.ts` runs canonical migrations and Better Auth migrations against PGlite, then verifies sign-up, sessions, registration, hashed-secret storage, scoped ingestion, duplicate handling, revocation, malformed input, health checks, and cross-account isolation.

```bash
pnpm exec vitest run apps/api/src/cloud-app.test.ts
pnpm exec vitest run apps/api/src/extraction-worker.test.ts
```

The worker suite uses deterministic synthetic model gateways to test atomic writes, retries, terminal failure, stale-job recovery, invalid evidence, project-scope safety, rollback, and lock enforcement without any external API key.

## Still pending

Live model-provider verification, consolidation/deduplication, OAuth/device-flow setup, rate limits, social login, context retrieval, hosted MCP, and verified Codex/Claude Code/OpenCode connectors. The initial cloud processes plaintext and does not claim E2EE or zero knowledge.
