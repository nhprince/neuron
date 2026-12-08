# NEURON — Implementation Status

Updated: 2026-12-03

This page distinguishes code that exists from product intentions and planned work.

## Repository foundation

| Area                                 | Status                                                        | Notes                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pnpm monorepo                        | Initial code committed                                        | Workspace manifests and strict TypeScript base                                                                                                                                                                                                                                                                                   |
| Shared contracts                     | Initial code committed                                        | Zod memory/source/context schemas                                                                                                                                                                                                                                                                                                |
| Memory core                          | Initial domain operations implemented                         | Source-validated ingestion with provider/integration-scoped event idempotency, proposal/approval policy, project dossier, lexical retrieval/context packing with shared validFrom/validUntil/expiresAt filtering, versioned memory edits, lifecycle transitions, tombstones, optimistic concurrency and repository port          |
| Database schema                      | Initial code committed                                        | Drizzle schema for accounts/devices/encrypted key envelopes/append-only ciphertext events/object refs/sync cursors                                                                                                                                                                                                               |
| API                                  | Initial code committed                                        | Hono routes, Worker and Node entry points; health and capability endpoints only                                                                                                                                                                                                                                                  |
| Frontend                             | Implemented in PRs #2, #5, and #6                             | Responsive shell; interactive Memory Library wired to `MemoryManagementService`; Project Dossier wired to `buildProjectDossier` and `buildContextPacket`; separate public landing page. Memory/project pages still use synthetic in-memory data only                                                                             |
| Local vault adapter                  | Repository boundary in PR #7; IndexedDB store merged in PR #8 | The repository adapter implements ingestion and management ports; the IndexedDB adapter stores opaque ciphertext envelopes and event tokens atomically. It is not wired to the web app, and the production cipher is still not implemented                                                                                       |
| Cryptographic architecture           | Direction selected in ADR-0007                                | Separate index/epoch keys, per-version DEKs, AES-256-GCM, HKDF-SHA-256, HMAC-SHA-256, random recovery secret; implementation and independent review are still pending                                                                                                                                                            |
| Vault protocol specification         | Draft V1 with Node and browser-engine vector tests            | Node Web Crypto and Playwright-pinned Chromium, Firefox and WebKit pass the standard and integrated vectors, JCS bytes, token derivation, memory/DEK/recovery envelopes and tamper rejection; independent protocol review and branded-browser/device validation remain pending                                                   |
| Browser-engine protocol verification | Passing                                                       | [Playwright CI run #121](https://github.com/nhprince/neuron/actions/runs/47085222727) passed all 11 checks in Chromium, Firefox and WebKit; these pinned engines are not branded browser release certifications                                                                                                                  |
| Tests                                | Passing                                                       | 53 unit tests across 9 test files, including five Node Web Crypto protocol-vector tests, source-event namespace/Unicode validation, two memory-validity boundary tests, and seven IndexedDB adapter tests for persistence, atomic idempotency, compare-and-swap, tombstone retention, malformed envelopes, and missing IndexedDB |
| CI                                   | Passing                                                       | Typecheck, 53 unit tests, and production build; [GitHub Actions run #121](https://github.com/nhprince/neuron/actions/runs/47085222727) passed on main after PR #15; browser vectors also passed 11 checks each in pinned Chromium, Firefox, and WebKit                                                                           |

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

1. Obtain an independent specialist review of ADR-0007, LOCAL_VAULT_ARCHITECTURE.md, and the draft LOCAL_VAULT_PROTOCOL_V1.md using PROTOCOL_V1_REVIEW_CHECKLIST.md. Resolve all Critical/High findings and record the reviewer decision before implementation.
2. After protocol approval, select and pin maintained production dependencies and freeze the approved envelope/AAD/vector version. The Node and Playwright-pinned Chromium, Firefox, and WebKit vector suites already pass; branded browser/device testing remains a release task.
3. Implement the production VaultCipher behind the existing boundary only after review; cover authentication failures, malformed envelopes, key/nonce freshness, version/epoch binding, recovery, and key rotation.
4. Implement encrypted vault backup/export and restore before promising clean-profile recovery. The recovery secret unlocks keys but is not a copy of encrypted memory data.
5. Build the browser unlock/lock and recovery ceremony without persisting plaintext keys or recovery material. Keep the app single-device until enrollment and rollback protections are reviewed.
6. Review IndexedDB transaction and metadata behavior, then connect the reviewed cipher and encrypted store to memory-management operations.
7. Replace synthetic Memory Library and Project Dossier fixtures only after encrypted persistence, backup/restore, and failure handling have passed browser-level tests.
8. Build a synthetic multi-turn project dataset and evaluate detailed dossier extraction; keep hosted inference opt-in.
9. Add a local/test extraction implementation behind the existing MemoryExtractor port.
10. Implement onboarding, Overview, Connections, and Privacy states from real capabilities; clearly mark unavailable capabilities rather than simulating success.
11. Design and review device enrollment, revocation, anti-rollback, tombstone synchronization, and offline-device recovery before adding cloud sync or a second assistant.
12. Expand the public marketing landing page once core account and memory workflows are persistent and validated.

## Completion standard

A feature is not complete because a document or interface mentions it. Mark an item implemented only when code, tests, and the relevant failure behavior exist and have been validated.
