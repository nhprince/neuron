# NEURON — Implementation Status

Updated: 2026-12-03

This page distinguishes code that exists from product intentions and planned work.

## Repository foundation

| Area | Status | Notes |
|---|---|---|
| pnpm monorepo | Initial code committed | Workspace manifests and strict TypeScript base |
| Shared contracts | Initial code committed | Zod memory/source/context schemas |
| Memory core | Initial code committed | Project dossier assembly, lexical ranking, context packing |
| Database schema | Initial code committed | Drizzle schema for accounts/devices/encrypted key envelopes/append-only ciphertext events/object refs/sync cursors |
| API | Initial code committed | Hono routes, Worker and Node entry points |
| Dashboard | Initial shell committed | React/Vite preview; API health status |
| Tests | Initial tests committed | Dossier, retrieval, API health/capability tests; CI added |
| CI | Passing on initial scaffold | Typecheck, 9 unit tests, production build; verify latest commit after schema changes |

## Not implemented

- User registration or authentication.
- Device enrollment or key recovery.
- Cryptographic envelope, encryption/decryption, or audited key management.
- Persistent local database or browser IndexedDB store.
- Applied PostgreSQL migrations or Neon connectivity.
- S3 object storage adapter.
- Cloudflare deployment configuration and live deployment.
- MCP server/client integration.
- Browser extension/site adapters.
- Desktop companion.
- Model-backed extraction.
- Embedding generation or vector retrieval.
- Multi-device synchronization.
- Permission management and sharing audit UI.

## Immediate engineering sequence

1. Validate the workspace in CI and fix all failures.
2. Add schema validation and tests for source events and memory candidates.
3. Add a local persistence adapter and versioned local memory repository.
4. Build a synthetic multi-turn project dataset and evaluate dossier extraction.
5. Add an extraction provider interface and local/test implementation; keep hosted inference opt-in.
6. Design and review the E2EE envelope/key hierarchy before writing crypto code.
7. Add Postgres and object-store adapters behind portable ports.
8. Add the first two integration adapters after verifying platform capabilities.

## Completion standard

A feature is not complete because a document or interface mentions it. Mark an item implemented only when code, tests, and the relevant failure behavior exist and have been validated.
