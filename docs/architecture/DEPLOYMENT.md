# NEURON — Deployment Guide

## Current stage

The cloud API, dashboard, extraction worker, authentication, and connectors can be built and run together. No managed Neon project, production host, domain, or live provider credential is provisioned by this repository. Do not assume a live deployment exists.

ADR-0009 selects a portable Node.js runtime and Neon PostgreSQL. Cloudflare Workers is optional future infrastructure, and Cloudflare R2 remains unapproved.

## Local development with Docker

The easiest full-stack path is Compose. It starts PostgreSQL, applies both schema families, and then starts the dashboard/API.

```bash
docker compose up -d --build
```

Services:

- `postgres`: local PostgreSQL 17 with a persistent volume.
- `migrate`: applies canonical Drizzle migrations and Better Auth migrations, then exits.
- `cloud`: serves the dashboard and API on `http://localhost:8787`.

Optional extraction worker:

```bash
export OPENAI_API_KEY="your-provider-key"
export EXTRACTION_MODEL="your-structured-output-model"
docker compose --profile extraction up -d --build worker
```

Use synthetic data only during development. The Compose secret is explicitly development-only; replace every secret for any non-local deployment.

## Local development without Docker

Requirements:

- Node.js 22.14+ (Node 24 recommended)
- pnpm 10+
- PostgreSQL reachable through `DATABASE_URL`

Copy `.env.example` to `.env`, configure the database and a new Better Auth secret, then run:

```bash
pnpm install
pnpm --filter @neuron/db db:migrate
pnpm --filter @neuron/api auth:migrate
pnpm dev
```

Start the extraction worker separately when model credentials are configured:

```bash
pnpm dev:worker
```

The Vite dashboard runs on `http://localhost:5173` and proxies auth/API calls to `http://localhost:8787`.

## Production image

Build one image containing the dashboard, API, workspace packages, and migration tooling:

```bash
docker build -t neuron-cloud .
```

The build stage runs `pnpm build` for every workspace. Production package exports resolve compiled `dist` files, while development exports continue to use TypeScript source.

Apply migrations before starting the cloud container:

```bash
docker run --rm --env-file .env neuron-cloud \
  pnpm --filter @neuron/db db:migrate

docker run --rm --env-file .env neuron-cloud \
  pnpm --filter @neuron/api auth:migrate
```

Run the application:

```bash
docker run --env-file .env -p 8787:8787 neuron-cloud
```

The same process serves:

- React dashboard at `/`
- OAuth sign-in at `/sign-in`
- OAuth consent at `/consent`
- Hono API at `/v1/*`
- Better Auth at `/api/auth/*`
- Hosted MCP at `/mcp`
- Health check at `/health`

Unknown API routes return JSON 404 responses. Non-API routes use the React SPA fallback.

Run the extraction worker as a second process or container:

```bash
docker run --env-file .env neuron-cloud \
  node apps/api/dist/extraction-worker-node.js
```

## Required environment

| Variable                      | Purpose                                                                |
| ----------------------------- | ---------------------------------------------------------------------- |
| `DATABASE_URL`                | Neon or other standard PostgreSQL connection string                    |
| `BETTER_AUTH_URL`             | Public application origin, including scheme                            |
| `BETTER_AUTH_SECRET`          | New random secret of at least 32 characters                            |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Comma-separated trusted web origins                                    |
| `AUTH_DISABLE_SIGN_UP`        | Set `true` after creating the owner's account on a personal deployment |
| `TRUST_PROXY`                 | Set `true` only behind a trusted reverse proxy                         |
| `WEB_DIST_DIR`                | Usually `apps/web/dist`                                                |
| `OPENAI_API_KEY`              | Required only for the extraction worker                                |
| `EXTRACTION_MODEL`            | Required only for the extraction worker                                |
| `OPENAI_BASE_URL`             | Optional OpenAI-compatible endpoint override                           |

Never commit `.env`, real credentials, tokens, or production connection strings.

## Rate limits

The single-process in-memory limiter applies per-client-IP limits:

| Route                | Limit                   |
| -------------------- | ----------------------- |
| `/api/auth/*`        | 20 requests / 5 minutes |
| `/v1/ingest`         | 120 requests / minute   |
| `/v1/hooks/*`        | 240 requests / minute   |
| `/v1/context`        | 120 requests / minute   |
| `/mcp`               | 120 requests / minute   |
| Other `/v1/*` routes | 300 requests / minute   |

Over-limit requests receive HTTP 429 and `Retry-After`. Forwarded IPs are trusted only when `TRUST_PROXY=true`; otherwise clients share a local key, avoiding spoofed `X-Forwarded-For` input.

The limiter is intentionally suitable for one personal cloud process. A multi-instance deployment requires a shared limiter/store before treating rate limiting as a fleet-wide control.

## Neon and production runtime

- Use standard Neon PostgreSQL; Singapore (`aws-ap-southeast-1`) where available and appropriate.
- Apply and review migrations before each deployment.
- Back up the database before applying destructive schema changes.
- Keep the Node API and extraction worker on the same image, with independent process supervision/restarts.
- Use HTTPS in production so Better Auth cookies and OAuth tokens are protected.
- Configure a reverse proxy only with `TRUST_PROXY=true` when it is actually trusted.
- Do not configure Cloudflare R2 unless the owner explicitly resolves its billing restriction.
- Do not place plaintext memory, source conversations, tokens, keys, or full context packets in logs or telemetry.

## Backup and restore

`GET /v1/backup` downloads an account-bound, versioned JSON backup with raw sources, projects, memories, revisions, evidence, delivery metadata, and extraction runs. Sessions, OAuth tokens, and connector credential hashes are excluded.

`POST /v1/backup/restore` restores into the authenticated account, preserves existing records, ignores conflicts, and is idempotent. Restored connectors are paused and extraction jobs are not requeued automatically. Use database point-in-time recovery for complete disaster recovery; application-level export does not include attachments stored outside PostgreSQL.

## Live verification checklist

1. `GET /health` returns `ok: true` after migrations.
2. `/` loads the real dashboard and `/sign-in` accepts the owner's credentials.
3. Register Codex, Claude Code, and OpenCode through the CLI.
4. Complete a real project conversation and verify raw source messages in the dashboard.
5. Run the extraction worker and verify source-linked memories and a project dossier.
6. Open another assistant and verify relevant context without copying a dossier manually.
7. Complete OAuth sign-in/consent in one MCP client, then call `memory_get_context`.
8. Verify revoked credentials stop working and another account cannot access the data.
9. Test duplicate event delivery and confirm no duplicate source messages.
10. Export/restore a database backup before treating persistence as operationally reliable.

## Deployment boundaries still requiring explicit work

- Select the actual host/domain and configure its secrets.
- Perform live model-provider and branded-client verification.
- Add shared rate limiting for multi-instance deployment.
- Add managed backup/export and tested restore procedures.
- Add full-text/vector indexing and memory consolidation.
