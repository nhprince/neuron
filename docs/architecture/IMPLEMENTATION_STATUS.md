# NEURON — Implementation Status

Updated: 2026-12-03

This page distinguishes code that exists from product intentions and planned work.

## Repository foundation

| Area | Status | Notes |
|---|---|---|
| pnpm monorepo | Initial code committed | Workspace manifests and strict TypeScript base |
| Shared contracts | Initial code committed | Zod memory/source/context schemas |
| Memory core | Initial domain operations implemented | Source-validated ingestion, proposal/approval policy, project dossier, lexical retrieval/context packing, versioned memory edits, lifecycle transitions, tombstones, optimistic concurrency and repository port |
| Database schema | Initial code committed | Drizzle schema for accounts/devices/encrypted key envelopes/append-only ciphertext events/object refs/sync cursors |
| API | Initial code committed | Hono routes, Worker and Node entry points; health and capability endpoints only |
| Frontend | Implemented in PRs #2, #5, and #6 | Responsive shell; interactive Memory Library wired to `MemoryManagementService`; Project Dossier wired to `buildProjectDossier` and `buildContextPacket`; separate public landing page. Memory/project pages still use synthetic in-memory data only |
| Local vault adapter | Repository boundary in PR #7; ciphertext-only IndexedDB store added in this PR | The repository adapter implements ingestion and management ports; the IndexedDB adapter stores opaque ciphertext envelopes and event tokens atomically. It is not wired to the web app, and the production cipher is still not implemented |
| Tests | IndexedDB adapter tests added; CI pending | Seven additional tests cover persistence across reopen, atomic idempotency, compare-and-swap, tombstone retention, malformed envelopes, and missing IndexedDB |
| CI | Last baseline passing; current changes pending | The previous baseline passed typecheck, 37 unit tests, and production build in [GitHub Actions run #89](https://github.com/nhprince/neuron/actions/runs/47055663754); this PR's new tests await validation |

## Design and frontend direction

- The approved product visual system is the warm-neutral, yellow-accent direction in root `DESIGN.md`.
- The complete Stitch handoff is preserved under `docs/design/STITCH_HANDOFF_V1/` as a reference for screen coverage, UX structure, and selected interactions only.
- Stitch-generated visual styling and HTML are not the source of truth and must not be copied wholesale into production.
- The frontend is implemented in the existing React/Vite TypeScript app. `/` renders the public landing page; `/app` and `/app/{memory,connections,privacy}` render workspace screens; `/app/projects/:projectId` renders a structured project dossier.
- Memory Library operations are wired to `MemoryManagementService`; Project Dossier and its simulated context preview use `buildProjectDossier` and `buildContextPacket` from `memory-core`.
- These two screens currently run against synthetic in-memory preview records only. They are interactive but reset on refresh and are not connected to user accounts or durable storage.
- Required scope: welcome/setup, Overview (populated and empty), Memory Library/detail/review, Project Dossier, Connections, Privacy/ownership, responsive mobile screens, and a separate public marketing landing page.
- The Memory Library and Project Dossier demonstrate real domain operations over synthetic preview records. `@neuron/local-vault` defines an injected cipher/repository boundary and now includes a standalone IndexedDB adapter that stores only ciphertext envelopes and opaque event tokens. The store is not connected to the web app and cannot be used for user data until a reviewed production cipher exists. Authentication, capture integrations, live provider permissions, and cloud sync are not implemented; do not present them as working features.

## Not implemented

- User registration or authentication.
- Device enrollment or key recovery.
- Cryptographic envelope, encryption/decryption, or audited key management.
- Production `VaultCipher`, key custody, recovery, and security-reviewed cryptographic envelope.
- Wiring the IndexedDB ciphertext store into the Memory Library and Project Dossier with durable user-owned data.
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

1. Review and resolve the local vault architecture proposal in PR #4: threat model, key hierarchy, recovery, device enrollment/revocation, rotation, and metadata visibility.
2. Implement the production `VaultCipher` behind the reviewed cryptographic design and have it independently reviewed before storing user data.
3. Review the IndexedDB adapter's metadata exposure and transaction behavior, then integrate it with the production cipher; retain atomic ingestion markers, compare-and-swap versions, and tombstones.
4. Replace synthetic in-memory preview records with the encrypted local repository and connect Memory Library and Project Dossier to real user data.
5. Build a synthetic multi-turn project dataset and evaluate detailed dossier extraction; connect the dossier to evolving project memory.
6. Add a local/test extraction implementation behind the existing `MemoryExtractor` port; keep hosted inference opt-in.
7. Implement onboarding, Overview, Connections, and Privacy states from real capabilities; clearly mark unavailable capabilities rather than simulating success.
8. Add portable PostgreSQL and S3 object-store adapters for opaque encrypted sync events after cryptographic review.
9. Build a trusted companion path and test a real capture integration, then add a second assistant and prove cross-provider context continuity.
10. Expand the public marketing landing page into the full scroll-driven story once core account and memory workflows are persistent.

## Completion standard

A feature is not complete because a document or interface mentions it. Mark an item implemented only when code, tests, and the relevant failure behavior exist and have been validated.
