# NEURON — Deep Project Analysis

**Date:** 2026-12-07
**Analysed at commit:** `5b6527d docs: refresh implementation status`
**Method:** Read of all 45 documentation files and all application/package source, plus empirical verification (test suite, typecheck, production build, live API responses, CSS token audit against `DESIGN.md`).
**Status:** Reference analysis. This document describes the repository as found; it does not change any decision.

---

## 1. What NEURON is

**NEURON** is an **open-source, privacy-first, user-owned memory layer for AI assistants**. Tagline: _"One memory. Every intelligence."_

The core thesis: people use multiple AI assistants (ChatGPT, Claude, Cursor, etc.), and each sees only a fragment of the user's context. Users endlessly re-explain their preferences, projects, architecture, decisions, constraints and progress. NEURON is an **independent memory layer that sits between the user and their AI tools** — it captures useful knowledge from _authorized_ interactions, organizes it into structured, evolving memory, and feeds _relevant, permission-filtered_ context to a _different_ connected assistant.

Three audiences: everyday AI users, developers/power users, and AI app developers (who would use NEURON as a memory SDK).

**The single most important distinction in this repository:** there is a large gap between what is _documented as intended_ and what is _implemented_. NEURON is currently a **very well-documented architecture project with a thin but high-quality vertical slice of domain code**. The repository's own `IMPLEMENTATION_STATUS.md` says this explicitly, and every claim the docs make about "not implemented" was confirmed to be true.

---

## 2. Repository at a glance

| Metric                     | Value                                                         |
| -------------------------- | ------------------------------------------------------------- |
| Tracked files              | 124                                                           |
| Commits                    | 163                                                           |
| Remote branches            | 17 (all merged to `main`; nothing open remotely)              |
| HEAD                       | `5b6527d docs: refresh implementation status`                 |
| Source languages           | TypeScript (strict), some JS test harness                     |
| Application/package source | ~2,100 lines TS + 523 lines CSS                               |
| Test suite                 | **53 tests / 9 files — all passing**                          |
| Typecheck / build          | **pass** (verified locally)                                   |
| API live check             | **verified responding** on `/`, `/health`, `/v1/capabilities` |
| License                    | **`UNLICENSED` — deliberately undecided**                     |

Monorepo layout:

```
apps/
  api/     Hono API (Worker + Node entry points)
  web/     React 19 + Vite 7 frontend
packages/
  contracts/    Zod schemas (memory, source events, context)
  memory-core/  engine, management, retrieval, dossier
  local-vault/  encrypted repository boundary + IndexedDB store
  db/           Drizzle PostgreSQL schema
docs/          45 files — the real bulk of the repository
```

Documentation is ~45 files versus ~20 source files. This is a **spec-first project**: the docs are the product.

---

## 3. Architecture

### 3.1 Target architecture (documented)

Five logical components:

| Component                       | Role                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Provider adapters**        | Connect one AI app to NEURON; normalize events, permissions, IDs and errors. Types: MCP, browser extension, desktop companion, native provider API, SDK. Each **publishes a capability manifest** (`capture_conversation`, `retrieve_context`, `write_memory`, `background_operation`, …) valued `supported` / `limited` / `unsupported` / `unknown`. |
| **B. Trusted Memory Companion** | The trusted execution boundary — normalization, extraction, local encrypted store, retrieval, policy enforcement, context packaging, key management, sync queue.                                                                                                                                                                                      |
| **C. Memory Engine**            | Provider-neutral domain logic: extraction, deduplication, conflict detection, confidence and sensitivity classification, provenance, ranking, packing, lifecycle.                                                                                                                                                                                     |
| **D. Local Memory Store**       | Encrypted-at-rest memory, versions, relationship edges, embeddings, sync queue.                                                                                                                                                                                                                                                                       |
| **E. Cloud Vault + Sync API**   | Account/device metadata, opaque ciphertext sync, tombstones, encrypted backups, rate limits. **Never plaintext.**                                                                                                                                                                                                                                     |

The hard architectural rules, repeated across 7 ADRs and 4 architecture documents:

1. Never move plaintext memory processing to the cloud to make integrations easier.
2. Never claim zero-knowledge without review.
3. Never claim cloud-side semantic search over ciphertext.
4. MCP is not conversation monitoring; it is a tool/context protocol.
5. An MCP client invoking a tool does **not** imply access to every message.
6. Remote MCP calls may run in the provider's cloud, so a remote MCP server must never be handed decryption keys.
7. All schemas must be versioned.

That last cluster of rules is unusually disciplined. Most projects in this space make exactly these overclaims, and NEURON's documentation explicitly forbids them. `SECURITY.md` §12 has a **public-claims policy** banning "unhackable", "perfectly private", "zero knowledge" and "only you can ever read it" until verified.

### 3.2 Implemented architecture (code)

```
apps/web ──► packages/memory-core ──► packages/contracts (Zod)
                    ▲
                    └── packages/local-vault ──► (injected VaultCipher + EncryptedVaultStore)
                                                       └── IndexedDbEncryptedVaultStore
apps/api ──► Hono routes (health + capabilities only)
packages/db ──► Drizzle schema (no migrations applied)
```

The dependency direction is genuinely clean. `contracts` has no dependencies beyond zod. `memory-core` depends only on `contracts`. `local-vault` bridges both. No package imports Cloudflare, Node, or a database driver — ADR-0003's rule is honoured in code, not just on paper. `apps/api/src/worker.ts` and `node.ts` are 10- and 16-line adapters around a shared `app.ts`.

---

## 4. The code, in detail

### 4.1 `@neuron/contracts` — the data model (132 lines)

Zod v4 schemas. This is where the memory model becomes concrete:

- **17 memory kinds**: `profile_fact`, `preference`, `goal`, `experience`, `knowledge`, `project_overview`, `feature`, `architecture`, `technology`, `decision`, `constraint`, `status`, `milestone`, `risk`, `open_question`, `next_step`, `temporary_context`.
- **Scopes**: discriminated union `{ type: "global" }` | `{ type: "project", projectId }`.
- **Epistemic status**: `explicit | inferred | confirmed | imported | disputed | retracted` — the explicit-versus-inferred distinction, encoded in the type system.
- **Sensitivity**: `public | personal | sensitive | restricted`.
- **Lifecycle**: `candidate | active | stale | archived | superseded | deleted`.
- **`MemoryItem`** carries `sourceRefs` (≥1 required), `confidence` 0–1, `createdAt` / `updatedAt` / `validFrom` / `validUntil` / `expiresAt`, `version`, `schemaVersion: 1`.
- **`SourceEvent`** carries `idempotencyKey`, `providerId`, `integrationId`, `conversationId`, `messageId`, `role`, `segments` (text | attachment), `occurredAt`, `capturedAt`, optional `sourceUri`.
- **`ContextRequest`** defaults to `allowedSensitivities: ["public", "personal"]` and `maxTokens: 2000` — least privilege by default.

This is a genuinely good schema design. Notably, `sourceRefs` is **required and non-empty**: you cannot create a memory without evidence. That enforces the provenance principle in the type system.

### 4.2 `@neuron/memory-core` — the domain (8 files)

**`engine.ts` (207 lines)** — `MemoryEngine.ingest()`:

- Validates every event against `sourceEventSchema`.
- **Idempotency**: derives a vault-wide key via `sourceEventStorageKey(providerId, integrationId, idempotencyKey)` as a JSON tuple, explicitly documented as necessary because _provider-local idempotency keys are not globally unique_. Rejects within-batch duplicates, then checks `store.hasProcessedEvent()`.
- Calls the injected `MemoryExtractor` with `{ events, existingMemories, now }`.
- **Evidence validation**: every candidate's `sourceRefs` must reference an event **inside the current batch**, or it throws `MemoryEvidenceError`. Provenance cannot be fabricated.
- **Auto-accept policy** (`shouldAutoAccept`): requires `epistemicStatus ∈ {explicit, confirmed}` AND `confidence ≥ 0.85` AND `sensitivity ∉ {sensitive, restricted}`. Otherwise the record lands as `candidate`. This is risk-based review rather than per-memory manual approval, exactly as the PRD requires.
- Atomic `commitIngestion`; if the store reports a lost race it returns `conflict: true` and **deliberately does not report uncommitted records as saved**.
- **No network calls, no database imports, no browser APIs** in this file.

There is also careful Unicode handling: `validateSourceEventKeyPart` rejects unpaired UTF-16 surrogates and enforces a 4096-byte UTF-8 limit, with a comment explaining that `TextEncoder` would silently replace them with U+FFFD and cause different runtimes to derive different token inputs. That is exactly the cross-runtime determinism bug that normally bites crypto projects later. Someone thought about this early.

**`management.ts` (276 lines)** — `MemoryManagementService`:

- A `LIFECYCLE_TRANSITIONS` state-machine table validated in both directions (allowed source and allowed target), throwing `MemoryLifecycleError` on illegal moves. `deleted: []` is terminal.
- `updateMemory`, `approveMemory`, `confirmMemory`, `archiveMemory`, `restoreMemory`, `deleteMemory`.
- **`approveMemory` and `confirmMemory` are deliberately distinct**, with the comment _"Approve a proposed memory without converting an inference into a confirmed fact."_ Approving promotes `candidate → active` but leaves `epistemicStatus` untouched; confirming sets `confirmed` and activates. This implements the "never silently promote inference to fact" rule precisely.
- `confirmMemory` refuses to confirm a `retracted` memory, and refuses to confirm from `archived` or `superseded`.
- `mutate()` enforces optimistic concurrency via `compareAndSwap` with explicit version numbers, throwing `MemoryConflictError` on mismatch.
- `searchMemoryLibrary()` — NFKC normalization, Unicode-aware tokenization (`\p{L}\p{N}`), weighted scoring (title 5 / content 2 / tags 4 / full-title substring 7). Deliberately includes candidates and archived records, with a comment noting this is intentionally _broader_ than retrieval eligibility.
- `deleteMemory` is a **tombstone transition**, not physical removal — the comment says durable adapters must retain authenticated metadata for sync propagation.

**`retrieval.ts` (146 lines)** — `rankMemories()` and `buildContextPacket()`:

- Filters to `lifecycle ∈ {active, stale}`, excludes `retracted`, applies `validFrom` / `validUntil` / `expiresAt`, enforces scope match, `allowedKinds`, `allowedSensitivities` and `includeInferred`.
- Scoring: token-overlap weights, project-scope bonus +2, `confirmed` bonus +1, `stale` penalty ×0.8.
- `buildContextPacket` greedily packs under `maxTokens` / `maxItems` and reports `omittedItems`.
- `estimateTokens` = `ceil(chars / 4)`, explicitly labelled an approximation to be replaced by real tokenizers.

**`project-dossier.ts` (83 lines)** — `buildProjectDossier()` maps `kind → section` across 11 sections (overview, features, architecture, technologies, decisions, constraints, currentStatus, milestones, risks, openQuestions, nextSteps) and returns `sourceMemoryCount`. The docstring states it _"never invents missing project details and never discards the underlying records"_ — empty sections stay empty. This is the anti-hallucination design.

**`memory-validity.ts` (17 lines)** — `isMemoryValidAt`: `validFrom` inclusive, `validUntil` and `expiresAt` exclusive, with a documented rationale that the caller supplies **one** clock value so a whole operation evaluates against a single instant. Tiny file, real thought.

**`extraction.ts` (25 lines)** — only the `MemoryExtractor` port. No implementation. This is the deliberate seam where a local model or user-selected inference provider would go.

**`store.ts` (23 lines)** — the `MemoryStore` port.

### 4.3 `@neuron/local-vault` — the crypto boundary

This is the most interesting part of the codebase.

`encrypted-memory-repository.ts` (244 lines) defines `EncryptedMemoryRepository`, which implements **both** `MemoryStore` and `MemoryRepository`, adapting plaintext domain ports to an encrypted-at-rest store. It is emphatically _not_ encryption — the header says it _"deliberately does not select an algorithm, nonce strategy, key hierarchy, or recovery mechanism."_

The correctness properties it enforces are strong:

- `decryptAndVerify()` re-validates the plaintext against `memoryItemSchema`, checks `parsed.version === envelope.recordVersion`, checks the decrypted ID matches the requested ID, and **recomputes the lookup token from the decrypted ID and compares it to the envelope's token**. That last check binds identity to the storage key and prevents envelope-swapping attacks.
- `listMemories()` detects duplicate lookup tokens and throws.
- `compareAndSwap` requires `updated.version === expectedVersion + 1` exactly — no version skipping.
- Every failure path throws `VaultIntegrityError`. Fails closed, never partial plaintext.
- Clones payloads at the boundary (`Uint8Array.from`) to prevent aliasing bugs.

`indexeddb-encrypted-vault-store.ts` (380 lines) is a real IndexedDB adapter with two object stores (`memory-envelopes`, `processed-event-tokens`). Its transaction logic is careful:

- `commitIngestion` opens one `readwrite` transaction across both stores, issues parallel `get()` requests to detect duplicate memory tokens _and_ event tokens, and only issues `put()` calls after **all** checks return clean. A duplicate returns `false` and writes nothing.
- `compareAndSwapMemory` reads the current envelope and compares `recordVersion` **within the same readwrite transaction** before `put()`.
- Every record read back is validated by `parseStoredEnvelope` — _"local browser storage is untrusted input."_ Corrupt records abort the transaction rather than being passed through.
- Handles `onversionchange` (closes the database if another tab needs a schema change) and `onblocked`.

Seven of the 53 tests cover this adapter: persistence, atomic idempotency, compare-and-swap, tombstone retention, malformed envelopes, missing IndexedDB.

**Critical caveat, stated repeatedly in code comments and READMEs:** this adapter _stores ciphertext but does not encrypt it_. The test suite uses a `TestVaultCipher` that is a **reversible XOR with `0xa5`** — explicitly marked _"intentionally NOT cryptography and must never be used outside this test file."_ The README warns: _"Never replace it with the reversible test cipher in the repository test suite."_

### 4.4 The Protocol V1 specification — the standout engineering work

This is where the project is most impressive. `docs/security/LOCAL_VAULT_PROTOCOL_V1.md` is a **complete byte-level cryptographic protocol specification**, backed by real, passing, cross-runtime test vectors.

**Key hierarchy (ADR-0007):**

- Random 128-bit non-secret vault ID.
- **VKB (Vault Key Bundle)**: `vaultIndexKey` (256-bit, stable — derives lookup tokens) plus `vaultEpochKey` (256-bit, rotated — derives DEK-wrapping keys). Independently CSPRNG-generated, never derived from each other, never uploaded.
- Fresh random 256-bit **DEK per immutable memory version**.
- **AES-256-GCM** (96-bit nonce, 128-bit tag) for payload and DEK wrap.
- **HKDF-SHA-256** with versioned purpose labels.
- **HMAC-SHA-256** for vault-scoped opaque lookup tokens.
- **Per-envelope wrapping key** derived from the epoch key with a fresh random 256-bit HKDF salt.
- **BIP-39 English 24-word / 256-bit entropy** recovery secret, fed directly to HKDF to derive the recovery wrapping key.
- Explicitly **not** using the account password as key material, and explicitly **not** using BIP-39's PBKDF2 mnemonic-to-seed (it is not a crypto wallet seed).

**Exact formats and sizes (verified against the code that reproduces them):**

| Format                     | Size            | Contents                                                                                                                                                      |
| -------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NVK1` (key bundle)        | **94 bytes**    | magic, bundleVersion, vaultId[16], keyEpoch, indexKey[32], epochKey[32]                                                                                       |
| Encrypted NVK1             | **110 bytes**   | AES-256-GCM ciphertext + tag                                                                                                                                  |
| `NVR1` (recovery envelope) | **190 bytes**   | magic, version, suite, vaultId, keyEpoch, salt[32], nonce[12], length, ct+tag                                                                                 |
| `NVM1` (memory envelope)   | **184 + ctLen** | magic, versions, suites, schemaVersion, vaultId, recordVersion, keyEpoch, token[32], contentNonce[12], ctLen, ct, wrapSalt[32], wrapNonce[12], wrappedDEK[48] |

AAD constructions are exact byte concatenations with trailing NULs:

```
Content AAD   = "NEURON/VLT/CONTENT\0" || U16BE(envVer) || U16BE(suite) || vaultId
                || memoryToken || U64BE(recordVersion) || U16BE(payloadSchemaVersion)
DEK-wrap AAD  = "NEURON/VLT/DEK-WRAP\0" || U16BE(envVer) || U16BE(suite) || vaultId
                || memoryToken || U64BE(recordVersion) || U64BE(keyEpoch)
Recovery AAD  = "NEURON/VLT/RECOVERY-ENVELOPE\0" || U16BE(recVer) || U16BE(suite)
                || vaultId || U64BE(keyEpoch)
```

The design insight worth calling out: **Content AAD deliberately excludes key epoch and DEK-wrap fields**, so during epoch rotation the DEK can be re-wrapped _without changing the content ciphertext at all_. That is a thoughtful property — it makes rotation cheap and preserves ciphertext integrity checks.

**Verification status (empirically run):** `docs/security/vectors/local-vault-v1.json` contains RFC 5869 HKDF, RFC 4231 HMAC and NIST SP 800-38D AES-256-GCM standard vectors plus a full synthetic integrated fixture, generated with `pyca/cryptography 46.0.4`. A single shared harness (`test-support/protocol-v1-webcrypto.js`, 401 lines, standard Web APIs only) runs **11 checks** and passes under Node Web Crypto and in Playwright-pinned Chromium, Firefox and WebKit (CI job `browser-vectors`). The harness even implements RFC 8785 JCS canonicalization with lone-surrogate rejection, and includes a tamper-rejection test.

**The honest framing** (repeated throughout the repository): these are _browser-engine_ compatibility checks, **not** branded-browser certification and **not** a security review. The vectors prove deterministic encoding and reference calculation — not production randomness or security.

### 4.5 `@neuron/db` — ciphertext-only schema (170 lines)

Six tables: `accounts`, `devices`, `vault_key_envelopes`, `vault_events`, `encrypted_blobs`, `sync_cursors`.

Notable design: `vault_events` is an **append-only log** with a `bigserial` cursor as primary key and a unique index on `(accountId, eventId)` for idempotency. The rationale is documented: a mutable "current row" model makes multi-device conflict recovery hard, while an append-only log lets devices fetch changes by cursor and merge after local decryption. The server never parses memory semantics. `devices` carries the comment _"Private keys and plaintext vault keys must never be written to this table."_

`encrypted_blobs.objectKey` is unique-indexed and documented as _"random and contains no user or project names."_

No migrations have been generated or applied.

### 4.6 `apps/api` — Hono shell (58 lines)

Three routes: `GET /`, `GET /health`, `GET /v1/capabilities`. The API was run and responds correctly. `/v1/capabilities` is a model of honest API design:

```json
{
  "apiVersion": "v1",
  "phase": "foundation",
  "capabilities": {
    "memoryCapture": false,
    "memoryRetrieval": false,
    "encryptedSync": false,
    "providerIntegrations": []
  },
  "note": "Memory capture, encryption, and provider integrations are not implemented yet."
}
```

The `onError` handler logs only `error.name`, with the comment _"Do not log request bodies, memory content, credentials, or headers here."_

### 4.7 `apps/web` — the frontend

Routing is a hand-rolled pathname switch in `App.tsx` (6 lines): `/app*` renders `AppShell`, everything else renders `MarketingLanding`. `pageFromPath()` maps to `overview | memory | connections | privacy | project`. No router library.

Pages: `MarketingLanding` (40 lines), `MemoryLibraryPage` (388), `ProjectDossierPage` (174), `WorkspacePages` (Overview / Connections / Privacy, 169), plus `AppShell`, `AppNavigation` and `ui.tsx` (135).

What is genuinely wired to real domain code:

- **MemoryLibraryPage** constructs a real `MemoryManagementService` over a `MemoryPreviewRepository` (an in-memory `Map`). Search, filters, edit, approve, confirm, archive, restore and delete (with a confirm dialog) all call through the real service — including optimistic-concurrency version numbers and tombstone deletion. Errors surface real domain error messages.
- **ProjectDossierPage** calls the real `buildProjectDossier()` and `buildContextPacket()`, and renders a "Context preview" card showing selected items and estimated tokens, badged **"SIMULATED · NOT SENT"**.

The demo data is 15 synthetic records in `dev/memory-preview.ts` (`demo-preference-001` … `demo-neuron-015`, plus `demo-archive-007`), clearly marked `DEMO DATA` / "Interactive development preview", with explicit notices that changes reset on refresh and no personal data is stored. This is the right way to build a preview — it does not fake capability.

Missing from the required screen scope (per ADR-0006): **welcome / guided setup**, and the **populated versus first-run-empty Overview states** are only partially covered. Overview exists but is neither a populated-with-memories state nor a designed empty state — it shows "Not set up" / "Not connected" / "Not available yet" cards and an empty activity panel.

---

## 5. Security posture

NEURON's security documentation is more rigorous than most shipped products'. `SECURITY_AND_PRIVACY.md` (182 lines) includes a threat model with named assets, threat actors and failure modes, six trust boundaries, a metadata-minimization section, a prompt-injection / memory-poisoning section, a logging prohibition list, recovery / deletion / backup rules, **10 named release gates**, and a public-claims policy.

`LOCAL_VAULT_ARCHITECTURE.md` adds honest scoping: XSS, endpoint malware, malicious builds and compromised updates are **out of scope of the browser application**; _"encryption-at-rest only helps while keys are unavailable"_; _"a non-extractable Web Crypto key is not a defense against hostile same-origin code."_

`PROTOCOL_V1_REVIEW_CHECKLIST.md` (7 review sections, informed reviewer profile, required finding format with severity levels, and three possible verdicts) exists specifically to commission an **independent review that has not yet happened**.

The security claim the project makes about itself: **nothing**. Correctly, it does not claim E2EE, zero-knowledge, or audited key management anywhere.

**Status: no production cipher, no authentication, no device enrollment, no cloud sync, no independent security review.** This is unambiguous and consistently stated across eight documents.

---

## 6. Design system

`DESIGN.md` (version: alpha) is the visual authority. Warm off-white canvas `#F7F7F5`, white surfaces, near-black `#171717` ink, restrained neutral borders `#E5E5DF`, and **yellow `#FACC15` as the signature accent**. Type scale 11–36px in Inter; radii 6–999px; spacing 4–64px; four primary navigation destinations (Overview, Memory, Connections, Privacy); mobile designed at 390px first-class.

Accent discipline is spelled out precisely: yellow for primary actions, selected states and active indicators; **near-black text on yellow, never white text on primary yellow**; _"yellow should be recognizable because it is intentional and relatively scarce"_; **do not use yellow as a warning state**; use the darker focus token and _"do not rely on a pale yellow glow."_

Accessibility: WCAG 2.2 AA (4.5:1 text, 3:1 large text and meaningful UI boundaries), never colour alone for status, respect reduced motion.

---

## 7. Findings, gaps and issues

### 7.1 Verified gaps against the stated scope

Everything in the documentation's "not implemented" lists is genuinely absent — confirmed: no provider adapters, no MCP code, no WXT extension, no Tauri application, no authentication, no migrations, no S3 adapter, no Cloudflare configuration, no embeddings, no synchronization, no extraction model, and no ciphertext store wired to the UI.

### 7.2 Concrete defects found

**1. `styles.css` has drifted from `DESIGN.md`.** All 16 CSS custom properties are _renamed_ relative to the design system:

| DESIGN.md token | CSS token  | Value       |
| --------------- | ---------- | ----------- |
| `primary`       | `--yellow` | `#FACC15` ✓ |
| `text-muted`    | `--muted`  | ✓           |
| `border`        | `--line`   | ✓           |
| `success`       | `--green`  | ✓           |
| `danger`        | `--red`    | ✓           |

Values match, but the naming does not, and several tokens are missing or hardcoded at use sites:

- **No `info` (`#315F91`) or `info-soft` (`#EAF2FB`) tokens at all.**
- **`warning` is `#92520B` in `DESIGN.md` but implemented as `#C27D35`** (`styles.css:94`) — a different hue. `warning-soft` (`#FFF3E0`) does not exist.
- `danger-soft` is `#FDECEC` in `DESIGN.md` but implemented as `#FCEDED`, with an additional undocumented red `#A43D3D`.
- `focus` (`#8A6A00`) is **not tokenized** — hardcoded in four places.
- Several ad-hoc colours appear nowhere in the design system: `#B99A24`, `#F8EFBF`, `#F8ECDD`, `#FCEDED`, `#A43D3D`.

`AGENTS.md` states: _"Update DESIGN.md deliberately when the visual system changes; do not introduce conflicting local palettes."_ That rule has been broken.

**2. A direct accessibility rule violation.** `DESIGN.md`: _"use the darker focus token … **do not rely on a pale yellow glow**."_ But `styles.css:486`:

```css
.memory-form-field input:focus,
.memory-form-field textarea:focus {
  outline: 3px solid #f8efbf;
  border-color: #b99a24;
}
```

`#F8EFBF` on white is roughly 1.1:1 contrast — effectively invisible as a focus indicator. The global `:focus-visible` correctly uses `#8A6A00`, but the form-field override (`:focus`, not `:focus-visible`) replaces it with this pale glow. This is a WCAG 2.4.7 / 2.4.11 (3:1 non-text contrast) failure in the memory edit modal.

**3. `App.tsx` routing is `window.location.pathname`-based with no history integration.** In-page navigation via `<a href>` triggers full document reloads. Functional for a preview, but it will need `history.pushState` or a router before this is a real single-page application.

**4. `MemoryLibraryPage` duplicates its load logic.** `reload()` (lines 97–114) and the inline `useEffect` body (lines 118–142) are near-identical. Redundant code and a maintenance hazard.

**5. `ProjectDossierPage` recomputes on every render.** `buildProjectDossier` and `buildContextPacket` run on every render with no `useMemo`, and `new Date().toISOString()` is captured per-render. Minor, but it also means the "generated at" timestamp churns.

**6. `MemoryPreviewRepository` is not encrypted, not persistent, and not the production path** — correctly so, and well placed at `apps/web/src/dev/`.

### 7.3 Documentation inconsistencies (minor but real)

- **ADR-0006 is titled and filed as "STITCH-LED-PRODUCT-UX" but supersedes the Stitch-led direction** — the filename now contradicts the decision it records. Confusing for future maintainers reading `docs/decisions/`.
- `PROJECT_CONTEXT.md` says _"PR #4 draft is superseded by ADR-0007 and must not be merged separately"_ — but all 17 remote branches are already merged and PR #4 no longer exists. Stale.
- `IMPLEMENTATION_STATUS.md` states _"53 unit tests across 9 test files"_ — accurate, confirmed by running the suite.

### 7.4 Risks

- **The independent crypto review is the single blocking dependency.** The project's own sequence is: review, pin dependencies, implement cipher, backup/restore, unlock ceremony, connect store. Steps 2–6 all depend on step 1. Nothing downstream can start until an external reviewer is engaged. This is the critical path and it has not started.
- **Extraction is a port with no implementation.** The `MemoryExtractor` seam is empty. ADR-0005 prohibits default cloud LLM extraction. Local model selection and hardware evaluation is an unstarted research task on the critical path for the vertical slice.
- **No first provider pair chosen** (`OPEN_QUESTIONS.md` P0 #1). Without it, no adapter exists.
- **License undecided** on a project intended to be open source.
- **"NEURON" legal and trademark clearance not done** — and the competitive landscape document itself acknowledges several existing projects named Neuron.
- **The two-assistant vertical slice is the stated first proof**, and it is currently unbuilt: every prerequisite is documented but nothing is implemented.

### 7.5 Genuine strengths

1. **Documentation integrity is exceptional.** Every "not implemented" claim in the documentation is actually not implemented. There is no aspirational overclaiming anywhere in 45 documents. That is rare, and it is the project's biggest asset.
2. **The capability-honesty pattern is enforced at runtime, not just in prose.** The API returns `memoryCapture: false`. The landing page shows "Not connected". The memory page shows "DEMO DATA". The dossier shows "SIMULATED · NOT SENT". The connections page says _"No assistant integrations are connected"_ and _"we will only show a connection as available after its capabilities have been verified."_ The application itself refuses to lie.
3. **The domain layer is clean and well tested.** 53 passing tests covering optimistic concurrency, lifecycle transitions, idempotency, evidence validation, temporal validity, fail-closed error paths and IndexedDB transaction semantics. The engine has zero I/O dependencies — it is pure, injectable and portable.
4. **The protocol specification is real, complete and continuously verified** across three browser engines. Most projects at this stage have a page of hand-waving.
5. **The approve-versus-confirm distinction** and the **auto-accept policy excluding `sensitive` / `restricted`** show the memory-quality principles were translated into code rather than prose.
6. **Cryptography is treated as security-critical correctly** — vetted primitives only, no custom algorithms, review gates before implementation, synthetic-only vectors.

---

## 8. Bottom line

NEURON is a **disciplined architecture-and-specification project in early implementation**, not a working product.

**What exists:** a provider-neutral memory domain engine with a genuinely good schema, explicit/inferred distinction, evidence-grounded provenance, idempotent ingestion, versioned lifecycle management, temporal validity, lexical retrieval and token-budgeted context packing — all tested and passing. Plus a byte-level crypto protocol specification with cross-engine-verified reference vectors, a ciphertext-only PostgreSQL schema, an honest API shell, and a frontend that exercises the real domain services over clearly-labelled synthetic data.

**What does not exist:** everything that would make it a product — a production cipher, authentication, device enrollment, key recovery flows, encrypted synchronization, any provider adapter, any extraction model, and the two-assistant vertical slice that is the stated first proof.

**The honest status in one line, straight from the repository:** _"Core contracts, memory orchestration, context retrieval, database schema, API shell, responsive frontend foundation, and CI exist. The ciphertext-only IndexedDB store adapter is implemented but not connected to the app; production encryption, user-facing persistent memory, cloud sync, and provider integrations are not implemented yet."_

**The critical path to anything real:** independent crypto review of Protocol V1 → pin dependencies → implement `VaultCipher` → encrypted backup/export/restore → browser unlock and recovery ceremony → connect the encrypted store to the memory UI → choose the first provider pair → implement an extractor → build the two-assistant slice. Steps 1 and 6 are external blockers that have not started.

**Where to focus first:**

1. Commission the Protocol V1 review, since everything cryptographic is blocked behind it.
2. Fix the `styles.css` design-token drift and the pale-yellow focus defect — both cheap, and the design system is already approved.
3. Resolve ADR-0006's misleading filename and the stale PR #4 reference so the decision record is not misleading.
4. Decide the license, since the repository is `UNLICENSED` on a project meant to be open source.
