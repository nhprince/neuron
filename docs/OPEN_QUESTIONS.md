# NEURON — Open Questions and Decision Register

This document is the active list of assumptions that still require validation. Resolve material items through a decision, experiment, or ADR.

## Direction resolved on 2026-12-11

- Cloud storage is canonical; local data is only tokens, cache, and pending outbox.
- The initial cloud performs plaintext extraction and retrieval and does not claim E2EE/zero knowledge.
- Codex and Claude Code are the first automatic proof; OpenCode is required in the initial coding-assistant release.
- Hosted MCP provides broad tool-based compatibility, followed by major coding-assistant adapters and browser extensions.
- The first runtime is portable Node.js + Neon PostgreSQL, not Workers-first.
- Better Auth is the initial dashboard/OAuth-MCP/device-authorization direction.
- The full implementation plan is `docs/product/CLOUD_FIRST_MASTER_PLAN.md`; the decision is ADR-0009.

## Remaining P0 implementation questions

1. Which exact model/provider and structured-output profile gives the best extraction cost, latency, and dossier quality?
2. Which current OpenCode plugin API version should be pinned, and what exact events provide prompt/response capture and context injection?
3. Which Node hosting provider/account and custom domain will serve the owner's first deployment?
4. Which Better Auth social login and OAuth/MCP profile should be enabled for the first personal deployment?
5. What extraction batching and consolidation intervals meet the continuity target without excessive model cost?
6. What context latency budget should automatic hooks target, and when should they fail open without context?
7. Which backup schedule and separate export destination satisfy the owner's durability requirement?
8. After Codex, Claude Code, and OpenCode, which assistants in the coverage register does the owner use daily and prioritize next?

## Earlier discovery questions

The register below contains earlier local-first questions. Items about local key custody, Protocol V1, multi-device HPKE enrollment, and local-only persistence belong to the paused E2EE research track unless they also apply to conventional cloud security.

## P0 — Resolve before implementation choices are locked

### 1. Initial provider pair

- Which first two AI assistants provide the best combination of accessible capture, reliable context delivery, user adoption, and testability?
- Can we test with free accounts, or do custom connectors require paid/workspace plans?
- What exact conversation content, event types, attachments, and metadata are available to each adapter?

### 2. Automatic capture path

- Is browser extension capture acceptable under each provider's terms and technical policy?
- Are official APIs or exports available for background capture?
- Can local desktop integration observe supported clients without scraping unsupported private APIs?
- What does "automatic" mean per provider: full conversation capture, selected messages, tool calls, or user-triggered import?

### 3. Trusted-client and remote MCP design

- How can a cloud-hosted AI provider retrieve local-decrypted context without giving the provider's remote MCP runtime decryption keys?
- Which clients support a local MCP server, secure tunnel, or desktop relay?
- When a provider calls remote MCP from its own cloud, how does the trusted client participate?
- Which integration can be the first reference design?

### 4. Memory extraction privacy

- Will extraction use a local model, a user-selected hosted LLM, or both?
- What is the quality/performance trade-off on consumer hardware?
- Can extraction be asynchronous without a cloud service receiving plaintext?
- What is the policy when an integration is remote and only exposes provider-side tool calls?

### 5. Vault implementation and security review

The key hierarchy and recovery direction are selected in ADR-0007. The following remain open before production implementation:

- Independently review the draft byte-level Protocol V1 format and its AAD, KDF labels, key/nonce lifecycle, deterministic token leakage, and key-recovery assumptions.
- Node Web Crypto vector tests and the Playwright-pinned Chromium, Firefox, and WebKit runs now pass all 11 integrated/standard checks. These builds are browser-engine evidence, not certification of branded Chrome, Firefox, or Safari releases. Verify supported branded browsers/devices as a release test; obtain independent protocol review before freezing V1.
- Select and review the maintained BIP-39 implementation; the draft fixes English 24-word entropy encoding and deliberately does not use mnemonic-to-seed PBKDF2.
- Complete branded browser/device compatibility validation for the actual supported versions and test Web Crypto behavior on each; Playwright's pinned engines are a useful baseline but not a browser-release certification.
- Specify and review device enrollment, authenticated HPKE key delivery, local device unlock, and revocation before multi-device sync.
- Define anti-rollback checkpoints, backup/restore, tombstone retention, and stale/offline device behavior.
- Decide encrypted local backup format, retention, export, and recovery UX.
- Implement fixed test vectors and the full failure-path test suite before connecting real user data.

### 6. Memory retention and deletion

- Are raw source transcripts retained by default, retained briefly, or not retained unless configured?
- How long do backups retain deleted ciphertext?
- How are deletions propagated to offline devices?
- How does the system prevent an old backup from reintroducing deleted memories?

### 7. Product scope and license

- Resolved in ADR-0008: Apache-2.0 across the entire repository, with DCO sign-off for contributions. Revisit only if a dual-licensing or separate-component licensing arrangement is introduced.
- Define contribution policy and CLA/DCO stance.

## P1 — Resolve during MVP validation

- Which local search engine/index is sufficient: SQLite FTS, vector extension, or a separate local vector store?
- Which embedding models can run locally on a broad range of devices?
- How will context token budgets be estimated for different models?
- Should memories be auto-activated by default when confidence is high, or should some categories always require confirmation?
- How should multiple projects with overlapping names or concepts be disambiguated?
- What is the minimum viable memory dashboard?
- How should provider-level permissions map to memory categories and sensitivity?
- What context provenance format should be visible to AI clients?
- How do we evaluate project dossier completeness and factual accuracy?
- Which telemetry is both useful and privacy preserving?

## P2 — Later product evolution

- Mobile background capture and sync.
- Multi-user shared project memories.
- Enterprise SSO, policy controls, and audit.
- Federated identity or portable key delegation.
- Advanced temporal graph queries.
- Multimodal memories for image/audio/document context.
- Cross-device local inference coordination.

## Resolved UX and infrastructure constraints

- The approved product visual direction is the NEURON-owned warm-neutral and yellow-accent system in root `DESIGN.md`.
- The React/Vite frontend foundation is implemented with a public landing entry and four workspace routes. The archived Stitch handoff is a UX/screen reference only, not the visual source of truth.
- The current UI screens are not yet backed by authentication, persistent memory operations, encryption, or provider integrations.
- Cloudflare R2 is unavailable for initial hosting because billing verification is blocked. Use Neon Object Storage behind the S3-compatible abstraction. Do not configure R2 until explicitly approved.

## Resolved stack decisions

- TypeScript-first monorepo with pnpm workspaces.
- React/Vite dashboard; Hono API with Cloudflare Worker and Node runtime adapters.
- PostgreSQL as the portable canonical database, Drizzle migrations.
- Neon Free as initial DB and S3-compatible object storage provider.
- Cloudflare Workers + Workers Static Assets for initial hosted app/API; Hyperdrive for Worker-to-Postgres access.
- WXT browser extension planned; Tauri desktop companion later.
- Better Auth selected as the intended self-hostable auth library; configuration/integration deferred.
- Avoid Cloudflare D1 as canonical DB and avoid R2 initially due to billing activation constraint.
- Memory extraction/indexing/retrieval stays in trusted client for E2EE mode.

## Current decisions

| Topic               | Current position                                                                 | Status                                                               |
| ------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Product name        | NEURON                                                                           | Working brand selected; legal clearance pending                      |
| Product scope       | Consumer product + developer infrastructure                                      | Direction selected                                                   |
| Target audience     | Both; start with developer/power-user MVP                                        | Direction selected                                                   |
| UX                  | One concise setup, automatic operation where supported                           | Product target                                                       |
| Deployment          | Hybrid with cloud-first experience                                               | Recommended direction                                                |
| Cloud storage       | Ciphertext-only under intended E2EE model                                        | Security target, not implemented                                     |
| Vault key hierarchy | Separate index/epoch keys, per-version DEKs, AES-256-GCM, random recovery secret | Architecture selected in ADR-0007; no production crypto or audit yet |
| Capture             | Automatic for supported/authorized integrations                                  | Product target; provider-specific                                    |
| Memory detail       | Detailed project dossiers plus profile, semantic, episodic, and temporary layers | Direction selected                                                   |
| Ownership           | Exportable, portable, self-hostable; no vendor lock-in                           | Product principle                                                    |
| AI context sharing  | Relevant, scoped, permission-filtered                                            | Requirement                                                          |
| Stack               | TypeScript/pnpm, React/Vite, Hono, Postgres/Drizzle, WXT, Tauri later            | Accepted in ADR-0003                                                 |
| License             | Apache-2.0                                                                       | Accepted in ADR-0008                                                 |

## How to close an open question

For each material decision:

1. State the exact question and options.
2. Record evidence, constraints, and trade-offs.
3. Run a proof or research spike where possible.
4. Write an ADR if the decision changes architecture or long-term compatibility.
5. Update this register and relevant documents.
