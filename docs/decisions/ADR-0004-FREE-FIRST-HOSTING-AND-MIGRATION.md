# ADR-0004: Free-first Hosting and Migration Strategy

- **Status:** Accepted for initial deployment direction
- **Date:** 2026-12-03

## Decision

Start with:

- **Cloudflare Workers + Workers Static Assets** for the dashboard assets and short-running API routes.
- **Neon Free** for standard PostgreSQL and S3-compatible object storage.
- **Cloudflare Hyperdrive** between the Worker and Postgres.
- **A Node.js Hono runtime adapter** kept deployable for alternative hosts.
- **No Cloudflare R2 at initial setup** because enabling an R2 subscription requires a Cloudflare checkout/payment profile; the project owner has previously had a payment-verification blocker.
- **No Cloudflare D1** as the canonical data store; PostgreSQL portability is more valuable than a Cloudflare-only database binding.

## Initial free-tier envelope (checked 2026-12-03)

### Cloudflare Workers Free

The documented Workers Free plan includes:

- 100,000 Worker requests per day.
- 10 ms CPU time per invocation.
- 128 MB memory.
- 50 subrequests per request.
- Hyperdrive is included, with 100,000 database queries per day on the Free plan.
- Requests served as static assets are free and unlimited when they do not invoke the Worker script.

### Neon Free

Current Neon Free documentation/announcements describe:

- 100 CU-hours of compute per project per month.
- 1 GB PostgreSQL storage per project.
- Up to 2 CU autoscaling.
- 5 GB public network transfer per project per month.
- 5 GB S3-compatible Object Storage per project.
- 10 branches per project.
- Compute scales to zero after five minutes of inactivity.
- A six-hour instant-restore/history window (not a substitute for an independent long-retention backup).
- When Free compute or transfer quotas are exhausted, operations may be blocked or compute suspended until reset/upgrade; persisted data is not automatically deleted.

Free tiers are suitable for prototype, beta, and early validation, not an uptime commitment. Re-check current plan pages before launch because quotas/pricing can change.

## Why this combination

- Cloudflare can host static assets and short API requests without a continuously running server.
- Hyperdrive connects Workers to standard PostgreSQL while pooling database connections.
- Neon Postgres remains a normal Postgres database and can be moved using standard dump/restore and migrations.
- Neon Object Storage speaks an S3-compatible API; a narrow storage adapter makes migration possible.
- The current user has a known R2 billing activation constraint, so Neon Object Storage is the lower-friction initial option.
- The memory engine and extraction must not run inside a 10 ms Worker invocation. Those operations belong on the trusted browser/desktop client.

## Cost and quota response

Never wait for a hard quota failure. Set monitoring and review thresholds at approximately:

- 60% of daily Worker request allowance sustained.
- 60% of daily Hyperdrive query allowance sustained.
- 70% of monthly Neon compute-hours, transfer, or storage.
- 70% of object storage capacity.

These are operational alert thresholds, not vendor-enforced limits.

### First upgrade

- Move Cloudflare Workers to the Paid Standard plan when request/CPU limits or production reliability justify it. The published starting subscription is $5/month and includes 10 million requests/month plus 30 million CPU milliseconds; overages are usage-based.
- Move Neon to the usage-based Launch plan when free compute, egress, storage, or restore history becomes a problem. Neon documents no monthly minimum for Launch; compute, storage, and transfer are metered at published rates.
- Keep the API on Workers unless CPU-heavy or long-running work actually needs a container. Do not migrate simply because user count increased.
- Configure spending alerts/limits before enabling paid usage. A strict Workers spending limit can reject further invocations at the cap, so set it intentionally and monitor it.

Do not design the product to assume quota overages are allowed on free plans. The first response to a limit warning is to upgrade or move the workload before the quota is exhausted.

## Alternative hosting and migration path

The same Hono Node server should be containerizable.

Possible next destinations:

- Railway or Render for a Node container during staging or early paid service.
- A small managed VPS in Singapore or another appropriate region when cost control and predictable always-on compute matter.
- A larger container platform when operational requirements justify it.
- Neon Launch/Scale, Supabase Postgres, managed PostgreSQL, or self-hosted PostgreSQL for database hosting.
- Neon Object Storage, Cloudflare R2, AWS S3, Backblaze B2, or another S3-compatible object store for blobs.

Free Railway/Render instances are useful for experiments and fallback testing, but not a guaranteed always-on production failover: Railway Free services sleep when idle and have very small resource/credit allowances; Render Free web services spin down after 15 minutes of inactivity and free Postgres expires after 30 days.

## Migration requirements

1. Hono routes and domain packages must have no Cloudflare imports.
2. All DB operations go through standard PostgreSQL/Drizzle migrations.
3. Do not use D1-specific SQL or platform-only database features.
4. Do not depend on Neon-only Functions, Auth, or proprietary query APIs.
5. Blob access goes through the S3-compatible adapter and a tested common operation subset.
6. API configuration uses standard environment variables such as `DATABASE_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`; Cloudflare-specific bindings are translated at the edge adapter.
7. Keep a tested Node container entry point and health endpoint.
8. Use exportable data formats and repeatable migrations.

## Explicit exclusions at MVP

- No always-on VM just to run a mostly idle API.
- No paid queue unless there is a demonstrated asynchronous cloud workload.
- No vector database or managed semantic search on the cloud. User memory retrieval and embeddings remain client-side.
- No raw transcript processing by a NEURON-hosted LLM under the E2EE product promise.
- No dependence on R2 until its subscription/payment setup is available and migration economics justify it.

## Source references

- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) — Free and Standard usage allowances; $5/month Paid minimum.
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/) — request, CPU, memory, and subrequest limits.
- [Cloudflare Hyperdrive pricing](https://developers.cloudflare.com/hyperdrive/platform/pricing/) — 100,000 SQL statements/day on Free; unlimited on Paid.
- [Neon Free Plan update, October 2, 2026](https://neon.com/blog/neon-free-plan-1-gb-per-project) — 1 GB Postgres, 100 CU-hours, 6-hour restore window, and 5 GB Object Storage.
- [Neon regions](https://neon.com/docs/introduction/regions) — Singapore availability for Postgres and Object Storage.
- [Railway pricing](https://railway.com/pricing) — Hobby and Pro service limits and availability targets.
- [DigitalOcean Droplet pricing](https://www.digitalocean.com/pricing/droplets) — Basic 1 GiB plan pricing.
