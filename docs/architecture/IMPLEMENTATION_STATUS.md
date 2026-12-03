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
| Dashboard | Temporary development shell | React/Vite preview; production UX is awaiting Stitch design and approval |
| Tests | Passing | 14 unit tests across 4 test files: ingestion policy/evidence/idempotency, dossier assembly, retrieval/context packing, API health/capability behavior |
| CI | Passing on latest tested code commit | Typecheck, 14 unit tests, production build; GitHub Actions run #36 succeeded |

## Design workflow

- Google Stitch is the selected UI design/prototyping workflow.
- Root `DESIGN.md` defines the semantic visual system starter.
- `docs/design/STITCH_PROJECT_BRIEF.md` defines onboarding, dashboard, memory, project dossier, connections, privacy and responsive screens.
- The current dashboard shell is not the approved product UI. Implement the final visual system only after the Stitch handoff is reviewed.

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

1. Add an encrypted local persistence adapter and versioned local memory repository.
2. Design and review the E2EE envelope, device-key hierarchy, recovery, rotation, and revocation before cloud sync.
3. Build a synthetic multi-turn project dataset and evaluate detailed dossier extraction.
4. Add a local/test extraction implementation behind the existing `MemoryExtractor` port; keep hosted inference opt-in.
5. Add portable PostgreSQL and S3 object-store adapters for opaque encrypted sync events.
6. Build a trusted companion path and test one real capture integration.
7. Add the second assistant and prove cross-provider context continuity.
8. Connect onboarding and dashboard to actual local memory state.

## Completion standard

A feature is not complete because a document or interface mentions it. Mark an item implemented only when code, tests, and the relevant failure behavior exist and have been validated.
