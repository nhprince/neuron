# NEURON — Persistent Project Context

Use this file as the quick-start context for any future AI coding or planning session. Read `AGENTS.md` for the full repository rules.

## Product

NEURON is a universal, privacy-first, user-owned memory layer for AI assistants.

**Tagline:** One memory. Every intelligence.

People use multiple AI assistants and repeatedly explain their identity, preferences, ongoing projects, architecture, decisions, constraints, and progress. NEURON should capture useful information from supported interactions, organize it as detailed, evolving memory, and provide relevant context to other connected assistants.

## Product decisions established by the owner

- Build for both everyday users and developers.
- Start with a developer/power-user-friendly MVP, then expand to general users.
- Setup should be as easy as possible: connect supported assistants once, then automatic capture and retrieval should run in the background wherever integration capabilities permit.
- Choose a hybrid architecture with a cloud-first-feeling UX.
- Keep plaintext memory processing and key operations in trusted user-controlled components.
- Managed cloud synchronization should store ciphertext only under the intended E2EE model.
- Automatic capture should preserve detailed project information, not merely a project name or one-line summary.
- Project memory should include architecture, technical functionality, requirements, decisions, constraints, current status, unresolved problems, and next steps when discussed.
- Memory must be user-owned, portable, exportable, and free of vendor lock-in.
- The project is open source; exact license still needs a decision.
- Selected working name is NEURON. Legal/trademark/domain clearance has not been completed.

## Important technical reality

No single integration guarantees automatic access to every message in every chatbot. MCP provides tools/context integration, not universal conversation monitoring. Capture and retrieval are separate problems. Some remote MCP requests originate from the AI provider's cloud; this affects where decryption can occur.

NEURON must not move plaintext processing to an untrusted backend simply to simplify a connector. A provider will necessarily see plaintext context deliberately sent to it. Do not promise universal capture until each adapter has been implemented and tested.

## Proposed system

1. Provider adapters: MCP, browser extensions, desktop/local adapters, native APIs, SDK.
2. Trusted Memory Companion: normalized ingest, extraction, local store/index, encryption/decryption, retrieval, policy enforcement, sync.
3. Memory Engine: fact/project extraction, provenance, confidence, temporal updates, deduplication, conflict detection, context assembly.
4. Cloud Vault: ciphertext sync/backup, device and account coordination, minimal metadata.
5. Dashboard: connection status, memory inspection/correction, permissions, export, deletion, audit.

## First proof

A two-assistant vertical slice:

1. User discusses a multi-feature project with Assistant A.
2. NEURON captures a supported conversation event.
3. It creates a detailed, source-grounded project dossier.
4. It encrypts and persists memory.
5. Assistant B requests relevant context.
6. B receives project architecture, decisions, status, constraints, and open work.
7. B can continue without the user repeating the background.

## Accepted initial stack and hosting direction

- TypeScript-first pnpm monorepo.
- Dashboard: React + Vite.
- API: Hono, with Cloudflare Workers and Node.js entry points.
- Database: standard PostgreSQL with Drizzle ORM and migrations.
- Initial hosting: Cloudflare Workers + Workers Static Assets.
- Initial database/storage: Neon Free PostgreSQL + S3-compatible Object Storage; choose Singapore `aws-ap-southeast-1` when available.
- Cloudflare Hyperdrive connects Workers to Postgres; use standard `DATABASE_URL` for Node deployments.
- Use a provider-neutral S3 `BlobStore` adapter. **Do not use Cloudflare R2 for the initial deployment** because its billing/payment verification is currently blocked. Use Neon S3-compatible Object Storage instead; keep R2 as a possible future adapter only after the owner confirms billing verification is available.
- No D1 as canonical DB; no cloud vector search; no cloud LLM extraction in E2EE mode.
- Browser integration: WXT + TypeScript.
- Future desktop companion: Tauri 2.
- UI direction: NEURON-owned warm-neutral visual system with a deliberate yellow signature accent, defined in root `DESIGN.md`. The archived Stitch export is a screen-coverage and UX reference only; do not copy its generated visual styling into production.
- Auth later: Better Auth with standard PostgreSQL.
- Tests: Vitest.
- Database schema: standard PostgreSQL via Drizzle, with accounts, devices, per-device encrypted key envelopes, append-only ciphertext sync events, encrypted object references, and per-device sync cursors.
- Local database: PostgreSQL 17 via `compose.yaml`.
- Portable Node container: root `Dockerfile`.

The Cloudflare Worker is a replaceable deployment adapter. The same Hono API should run on Node containers. Database, blob storage, and background jobs must stay behind portable interfaces.

## Security architecture decision

ADR-0007 selects the local-first vault key hierarchy: an independent stable vault index key, a rotatable epoch encryption key, one-time per-version DEKs, AES-256-GCM authenticated encryption, HKDF-SHA-256 purpose separation, HMAC-SHA-256 lookup tokens, and a separate random 256-bit recovery secret. The first browser vault is single-device and recovery-unlocked per new session. Multi-device HPKE enrollment and cloud sync remain deferred. This is architecture only: no production cipher, key recovery, or security audit exists. Read ADR-0007, docs/security/LOCAL_VAULT_ARCHITECTURE.md, and the draft docs/security/LOCAL_VAULT_PROTOCOL_V1.md plus its vectors before changing local-vault code. Protocol V1 remains a draft, not independently reviewed or implemented. Five Node Web Crypto regression tests pass, and the shared harness passes 11 checks each in Playwright-pinned Chromium, Firefox and WebKit. This is browser-engine compatibility evidence, not branded-browser certification or a security audit. The independent reviewer handoff is docs/security/PROTOCOL_V1_REVIEW_CHECKLIST.md.

## Initial code foundation

The repository contains a pnpm/TypeScript workspace, shared Zod contracts for memory/source events/context requests, a provider-neutral memory ingestion engine (candidate validation, source-evidence checks, safe auto-accept policy, idempotent atomic-store contract), versioned memory management operations (edit, approval, confirmation, archive, restore, tombstone deletion, optimistic concurrency), an `@neuron/local-vault` encrypted repository boundary with injected `VaultCipher` and `EncryptedVaultStore` ports plus a standalone ciphertext-only IndexedDB adapter, project dossier assembly, lexical ranking and context packing with shared temporal validity filtering, a Drizzle schema for ciphertext-only sync, a Hono API with Node and Worker entry points, a responsive React/Vite frontend foundation with separate public and workspace routes, a Docker Node API image, local PostgreSQL Compose service, and Vitest/CI. Persistent local storage, actual encryption, model-backed extraction, automatic provider capture, cloud sync, and provider integrations are not implemented.

## Current repository status

Early implementation. The Memory Library and Project Dossier are interactive over synthetic in-memory records, using the real memory-management, dossier-assembly, and context-packing logic. Demo changes reset on refresh. The encrypted repository adapter is a boundary and the ciphertext-only IndexedDB store is merged and CI-tested, but neither is connected to the web UI; there is no production cipher, authentication, key recovery, cloud sync, provider integration, or security audit. The selected key architecture is documented in ADR-0007 and docs/security/LOCAL_VAULT_ARCHITECTURE.md; the original PR #4 draft is superseded by that decision and must not be merged separately.

## Read next

- `docs/product/PRD.md`
- `docs/architecture/SYSTEM_ARCHITECTURE.md`
- `docs/architecture/MEMORY_MODEL.md`
- `docs/security/SECURITY_AND_PRIVACY.md`
- `docs/architecture/INTEGRATIONS.md`
- `docs/architecture/HOSTING_AND_SCALING.md`
- `docs/architecture/DATABASE_SCHEMA.md`
- `docs/architecture/DEPLOYMENT.md`
- `DESIGN.md`
- `docs/design/STITCH_HANDOFF_V1/` (archived UX/screen reference)
- `docs/decisions/ADR-0006-STITCH-LED-PRODUCT-UX.md` (current NEURON-owned visual direction)
- `docs/decisions/ADR-0003-PORTABLE-TYPESCRIPT-STACK.md`
- `docs/decisions/ADR-0004-FREE-FIRST-HOSTING-AND-MIGRATION.md`
- `docs/decisions/ADR-0005-TRUSTED-CLIENT-EXTRACTION.md`
- `docs/OPEN_QUESTIONS.md`
