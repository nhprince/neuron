# NEURON — Hosting, Scaling, and Portability

**Checked:** 2026-12-03; superseded for initial runtime selection on 2026-12-11

**Initial deployment:** portable Node.js API/background worker + Neon PostgreSQL, per [ADR-0009](../decisions/ADR-0009-CLOUD-CANONICAL-MEMORY.md)

**Principle:** Cloud provider is replaceable; data formats and interfaces are not.

> The initial managed cloud performs extraction and retrieval, so a portable Node runtime is the simplest first deployment. Cloudflare Workers remains a possible future adapter, not a prerequisite. Neon PostgreSQL remains canonical and Cloudflare R2 remains unapproved.

## 1. Deployment topology

```text
Browser / Desktop / AI Clients
          |
          | HTTPS
          v
Cloudflare edge
  - Static dashboard assets
  - Hono API Worker
  - TLS, CDN, basic abuse protection
          |
          | Hyperdrive (pooled Postgres connections)
          v
Neon PostgreSQL (Singapore region where available)
  - Account/auth metadata
  - Devices and connector metadata
  - Encrypted-record metadata
  - Opaque encrypted payloads or object references
          |
          +---- Neon S3-compatible Object Storage
                - Encrypted source archives
                - Encrypted large memory payloads
                - Encrypted attachments / backups

Trusted user client:
  - Capture
  - Memory extraction
  - Local index / embeddings
  - Decryption
  - Context filtering and packing
  - Encryption before cloud sync
```

The trusted client must never send plaintext memory to the vault API. The cloud API must not perform semantic search on plaintext or use a hosted LLM to extract memories under the E2EE mode.

## 2. Initial tier (free)

### Cloudflare

- Workers for short API calls.
- Workers Static Assets for the React/Vite dashboard.
- Hyperdrive for pooled access to external Postgres.
- Cloudflare Free gives a useful starting envelope: 100,000 Worker requests/day and 10 ms CPU per invocation.
- Static asset requests that do not invoke Worker code are free and unlimited.
- Hyperdrive Free documents a 100,000-query/day allowance.

### Neon

- Standard PostgreSQL with free compute, storage, and network transfer quotas.
- S3-compatible object storage with a free per-project allowance.
- Choose the Singapore (`aws-ap-southeast-1`) region when provisioning if it is offered for both the selected Postgres project and Object Storage; it is geographically suitable for a Bangladesh-first beta.
- Free compute scales to zero after inactivity; this reduces cost but can cause a cold-start delay.
- Free quotas can suspend compute when exhausted; retain export/backup procedures and alerts.

### What runs where

- Dashboard JS/CSS/images: Cloudflare static asset network.
- Short auth and sync API routes: Cloudflare Worker.
- PostgreSQL: Neon.
- Larger encrypted objects: Neon Object Storage using S3-compatible calls.
- Extraction, embedding, ranking, decryption, context creation: trusted client.
- No cloud vector database, managed LLM, or worker-side transcript parsing in the initial E2EE architecture.

## 3. First paid tier

Move to paid service before hard limits are reached:

- Cloudflare Workers Standard: published $5/month minimum account charge, with 10 million requests and 30 million CPU milliseconds included; above-included usage is usage-based.
- Neon Launch: no monthly minimum; metered compute/storage/network and Object Storage.
- Configure spending notifications/limits and operational alerts.
- Maintain a separate staging environment and test restore/migration procedures.

## 4. Paid hosting path

### First paid step

Keep the Workers architecture and upgrade only the services that are approaching limits:

- Cloudflare Workers Standard starts at a $5/month account minimum and includes 10 million requests/month and 30 million CPU milliseconds/month. Additional usage is metered.
- Neon Launch is usage-based with no monthly minimum; use its published rates and set spending controls.
- Enable longer restore history and independent encrypted backups before real production data is stored.

### When a Node container becomes useful

Move the Hono API to a container only when we need always-running processes, longer execution, custom runtimes, or predictable CPU/memory allocation.

- Railway Hobby: $5/month minimum usage; resource-based billing and up to 5 replicas; 99.9% published availability target.
- Railway Pro: $20/month minimum; 99.99% published availability target.
- DigitalOcean Basic 1 GiB Droplet in Singapore: currently listed at $6/month, but we manage OS patching, firewall, monitoring, failover and backups.

These are different operational models: managed container convenience versus VPS control. Keep PostgreSQL managed and use object storage independently in either case.

## 5. Alternative Node hosting

The same Hono application should run through `@hono/node-server` and a Docker image.

Use this for:

- CI integration tests.
- Preview environments.
- A Railway/Render deployment if needed.
- A small Singapore-region VPS for predictable always-on service.
- A future container orchestration environment.

Free Render and Railway services are not production-equivalent to Workers: they may sleep when idle, have resource/credit limits, or use ephemeral local filesystems. Use a managed external database and object store; never persist NEURON data to the API container filesystem.

## 6. Storage abstractions

### PostgreSQL

Use generic SQL and Drizzle migrations. Keep the Postgres schema portable. Avoid provider-specific auth, functions, extensions, and custom SQL in core flows unless introduced through a documented optional adapter.

### Object storage

Expose a `BlobStore` interface with operations such as:

- `putObject(key, body, contentType, metadata)`
- `getObject(key)`
- `deleteObject(key)`
- `headObject(key)`
- `createPresignedUpload(...)` only if required later.

Use a tested S3-compatible subset. Migration targets include Neon Object Storage, Cloudflare R2, AWS S3, and Backblaze B2. Do not assume every provider implements every optional S3 feature.

### Background jobs

Do not add a cloud queue until a cloud-side asynchronous workload exists. The first capture and extraction pipeline runs on the trusted client. If later needed, define a `JobQueue` port and add Cloudflare Queues or another provider adapter. Keep queue messages opaque/non-sensitive.

## 7. Regional design

For a Bangladesh-first initial beta:

- Prefer Singapore (`ap-southeast-1`) for the database and object store if supported by the chosen plan.
- Cloudflare Workers execute at the edge; use Hyperdrive and database placement guidance for database-heavy requests.
- Keep API routes short and avoid serial DB round trips.
- Measure actual p95 latency from Bangladesh before making performance claims.
- Future users can be served globally; add regional data residency or database replicas only when user demand and compliance requirements justify them.

## 8. Quota and cost monitoring

Track without inspecting memory contents:

- Worker requests, CPU time, error rate, and 429 responses.
- Hyperdrive query consumption.
- Neon compute-hour usage, storage, egress, connection saturation.
- Object storage bytes and network transfer.
- API response latency and sync failure rate.

Alert before thresholds. A free-tier quota is a hard cap, not a guaranteed burst pool.

## 9. Scaling path

1. **Prototype:** Cloudflare Free + Neon Free; synthetic/user-authorized test data.
2. **Private beta:** Cloudflare Free/paid depending usage; Neon Free/Launch; S3-compatible encrypted blob storage.
3. **Public launch:** Paid Workers with spending guardrails, Neon Launch/Scale, backups, monitoring, error reporting with redaction, and documented restore tests.
4. **Growth:** Add a dedicated Node worker/container for non-edge workloads if needed; keep short APIs at the edge. Introduce queue/worker pools only for measured workloads.
5. **Large scale:** Evaluate separate regions, replicas, partitioning, larger managed Postgres, dedicated object storage, and enterprise identity requirements based on real usage.

## 10. Important operational truth

When a free quota is exhausted, a vendor generally rejects or suspends the affected workload; it does not automatically migrate NEURON to another provider. Portability makes a planned migration possible, but reliable continuity requires alerts, budget, tested backups, and an explicit deployment change before the cap is hit.

## Source references

- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Cloudflare Hyperdrive pricing](https://developers.cloudflare.com/hyperdrive/platform/pricing/)
- [Neon Free Plan update](https://neon.com/blog/neon-free-plan-1-gb-per-project)
- [Neon region availability](https://neon.com/docs/introduction/regions)
- [Railway pricing](https://railway.com/pricing)
- [DigitalOcean Droplet pricing](https://www.digitalocean.com/pricing/droplets)
