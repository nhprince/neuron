# NEURON API

The API is a Hono application with two thin runtime adapters:

- `src/worker.ts` — Cloudflare Workers entry point.
- `src/node.ts` — portable Node.js entry point.

The route/domain implementation lives in `src/app.ts` and must not depend on Cloudflare bindings.

## Local development

From the repository root:

```bash
pnpm dev:api
```

Default address: `http://localhost:8787`

## Routes

- `GET /` — service identity.
- `GET /health` — health check.
- `GET /v1/capabilities` — explicit capability status.

Memory capture, retrieval, encryption, synchronization, and provider integrations are intentionally not exposed yet.

## Hosting

The Node entry point can run in a container or on a Node-compatible host. The Worker entry point is intended for Cloudflare Workers. Add platform-specific bindings only in a separate adapter; never import Cloudflare types into `packages/*`.
