# NEURON — Deployment Guide

> **2026-12-11:** ADR-0009 selects a portable Node.js API/background worker and Neon PostgreSQL for the first cloud deployment. Cloudflare Workers is optional future infrastructure and R2 remains unapproved. Update the concrete provider/domain sections after the owner selects the initial host.

## Current stage

The API and dashboard scaffold can be built locally. The cloud deployment resources have not yet been provisioned. Do not assume a live site or production database exists.

## Local development

Requirements:

- Node.js 22.14+ (Node 24 recommended).
- pnpm 10+ (Corepack is optional).
- Docker (only for local PostgreSQL).

```bash
pnpm --version
pnpm install
# Copy .env.example to .env using your shell or file manager.
docker compose up -d postgres
pnpm dev
```

API: `http://localhost:8787`  
Dashboard: `http://localhost:5173`

The database schema is an initial definition; migrations need to be generated and reviewed before application code begins writing to PostgreSQL.

## Node container

Build:

```bash
docker build -t neuron-api .
```

Run:

```bash
docker run --rm -p 8787:8787 neuron-api
```

The same Hono API has a Node entry point so it can be deployed on a container host or VPS without replacing route/domain code.

## Initial cloud target

- Cloudflare Workers + Workers Static Assets for dashboard and short API routes.
- Cloudflare Hyperdrive for managed PostgreSQL connections from Workers.
- Neon PostgreSQL as the initial portable Postgres provider.
- Neon S3-compatible Object Storage for encrypted large objects.
- Trusted client for plaintext memory processing and all encryption/decryption.

The Cloudflare adapter is not yet configured or deployed. Use Cloudflare's current `cf` CLI for a new project; do not add a Wrangler configuration unless the project explicitly transitions to Wrangler.

## Portability requirements

- API/domain packages must not import Cloudflare bindings.
- All database access uses standard PostgreSQL and reviewed Drizzle migrations.
- Object storage uses a documented S3-compatible subset behind an interface.
- No provider-specific database functions or auth tables in core application schemas.
- Keep the Node container build tested in CI.
- Export, restore, and migration procedures must be tested before real user memory is stored.

## Scaling principle

Upgrade the current provider or move the API/database/object store independently. Free-tier exhaustion is not automatic failover; alert and migrate before limits are reached. See [hosting and scaling](HOSTING_AND_SCALING.md).
