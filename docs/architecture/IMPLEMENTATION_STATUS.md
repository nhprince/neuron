# NEURON — Implementation Status

Updated: 2026-12-03

This page distinguishes code that exists from product intentions and planned work.

## Repository foundation

| Area | Status | Notes |
|---|---|---|
| pnpm monorepo | Initial code committed | Workspace manifests and strict TypeScript base |
| Shared contracts | Initial code committed | Zod memory/source/context schemas |
| Memory core | Initial code committed | Source-validated ingestion engine, safe auto-accept/proposal policy, atomic idempotency contract, project dossier, lexical retrieval, context packing |
| Database schema | Initial code committed | Drizzle schema for accounts/devices/encrypted key envelopes/append-only ciphertext events/object refs/sync cursors |
| API | Initial code committed | Hono routes, Worker and Node entry points; health and capability endpoints only |
| Frontend foundation | Implemented in PR #2; pending review | Responsive React/Vite shell, four workspace routes, public landing entry, reusable UI/navigation/page modules, honest unavailable states; no data operations are wired yet |
| Tests | Passing | 14 unit tests across 4 test files: ingestion policy/evidence/idempotency, dossier assembly, retrieval/context packing, API health/capability behavior |
| CI | Passing on latest tested code commit | Typecheck, 14 unit tests, production build; GitHub Actions run #36 succeeded |

## Design and frontend direction

- The approved product visual system is the warm-neutral, yellow-accent direction in root `DESIGN.md`.
- The complete Stitch handoff is preserved under `docs/design/STITCH_HANDOFF_V1/` as a reference for screen coverage, UX structure, and selected interactions only.
- Stitch-generated visual styling and HTML are not the source of truth and must not be copied wholesale into production.
- The frontend foundation is implemented in the existing React/Vite TypeScript app. `/` renders the public landing page; `/app` and `/app/{memory,connections,privacy}` render the authenticated-workspace preview shell (authentication is not implemented).
- Required scope: welcome/setup, Overview (populated and empty), Memory Library/detail/review, Project Dossier, Connections, Privacy/ownership, responsive mobile screens, and a separate public marketing landing page.
- Current UI screens are structured previews with honest unavailable states. Memory CRUD/search, persistent state, authentication, live connectors, and security controls are not implemented; do not present them as working features.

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

1. Establish the production frontend foundation in the existing React/Vite app: design tokens, accessible component primitives, routing, responsive app shell, and distinct public/app surfaces.
2. In parallel, review the local vault threat model and E2EE key hierarchy before implementing durable local persistence. Define the storage interface and versioned repository without prematurely storing plaintext personal memory.
3. Implement memory library workflows against the existing memory-core contracts: list, search, inspect provenance, edit/correct, archive/delete, and proposed-memory review.
4. Build a synthetic multi-turn project dataset and evaluate detailed dossier extraction; connect the Project Dossier to structured memory state.
5. Add a local/test extraction implementation behind the existing `MemoryExtractor` port; keep hosted inference opt-in.
6. Implement onboarding, Overview, Connections, and Privacy states from real capabilities; clearly mark unavailable capabilities rather than simulating success.
7. Add portable PostgreSQL and S3 object-store adapters for opaque encrypted sync events after cryptographic review.
8. Build a trusted companion path and test a real capture integration, then add a second assistant and prove cross-provider context continuity.
9. Implement and optimize the separate public marketing landing page, including reduced-motion and mobile fallbacks.

## Completion standard

A feature is not complete because a document or interface mentions it. Mark an item implemented only when code, tests, and the relevant failure behavior exist and have been validated.
