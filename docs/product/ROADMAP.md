# NEURON — Roadmap

**Status:** Historical discovery roadmap; the accepted execution sequence is [CLOUD_FIRST_MASTER_PLAN.md](CLOUD_FIRST_MASTER_PLAN.md).

> The cloud walking skeleton comes first, followed by the Codex → Claude Code automatic proof, OpenCode and hosted MCP, the major coding-assistant adapter register, browser connectors, and public-readiness work. The staged local-encryption-first sequence below is retained for historical context.

## Guiding strategy

Build a narrow but real cross-assistant experience before expanding integrations or infrastructure. The first proof must demonstrate detailed memory continuity and a credible privacy boundary, not merely a dashboard or an MCP tool that stores one-line facts.

## Stage 0 — Product and technical discovery

**Objective:** Resolve high-risk assumptions before choosing a stack.

Deliverables:

- Product requirements and personas.
- Threat model and data-flow review.
- Provider capability investigation.
- Competitor evaluation and differentiation statement.
- Memory quality evaluation dataset using synthetic conversations.
- Recovery/key management design review.
- License decision and brand clearance plan.

Exit criteria:

- One viable capture mechanism and one viable retrieval mechanism selected for Assistant A.
- One different Assistant B integration path identified.
- Trusted-client approach is technically viable.
- Data model and encryption boundary reviewed.

## Stage 0.5 — Repository and runtime foundation

**Objective:** Create the portable application skeleton and prove that the API/domain layers can run independently of the hosting provider.

Deliverables:

- pnpm workspace and strict TypeScript configuration.
- Shared Zod contracts.
- Pure TypeScript memory-core package with source-grounded project dossiers and context packing.
- Hono API with Worker and Node entry points.
- Health endpoint and portable local development flow.
- Vitest tests and CI checks.
- Hosting and scaling ADRs.

Exit criteria:

- Core packages have no Cloudflare or provider imports.
- Unit tests cover relevance, scope, sensitivity, token budget, and provenance.
- API health endpoint works in Node and Worker test environments.
- Build/typecheck/test run from repository root.

## Stage 1 — Local memory engine

**Objective:** Prove capture, extraction, structured memory, and retrieval without cloud complexity.

Deliverables:

- Versioned source-event schema.
- Memory record schema.
- Local encrypted database.
- Extraction pipeline for personal facts and detailed project dossiers.
- Provenance and explicit/inferred labeling.
- Deduplication and versioned updates.
- Local lexical retrieval and context packer.
- Memory inspect/edit/export/delete interface or CLI.
- Synthetic evaluation fixtures.

Exit criteria:

- Project dossier contains meaningful details without inventing unsupported facts.
- Source references survive updates and consolidation.
- Retrieval selects relevant project details and excludes unrelated categories.
- Schema migrations and tests work.

## Stage 2 — Two-assistant vertical slice

**Objective:** Demonstrate provider-neutral continuity.

Deliverables:

- Adapter for Assistant A with a valid capture path.
- Adapter for Assistant B with a valid context retrieval path.
- Connector capability manifests.
- Provider authentication and permission handling.
- Context delivery audit.
- Integration test scenario.

Exit criteria:

- Discuss a multi-feature project with A.
- NEURON creates a detailed, source-grounded dossier.
- B can retrieve and explain architecture, decisions, current state, constraints, and open work.
- User does not need to manually copy the dossier.

## Stage 3 — Encryption and cloud vault

**Objective:** Add secure cross-device sync without exposing memory plaintext to the cloud.

Deliverables:

- Reviewed key hierarchy and recovery design.
- Client-side encryption envelope.
- Ciphertext-only vault API.
- Device authorization and revocation.
- Idempotent sync, versions, tombstones, and conflict handling.
- Encrypted backup and restore.
- Metadata exposure inventory and privacy review.

Exit criteria:

- Cloud storage inspection reveals no plaintext memories or decryption keys.
- Tampered/replayed records are rejected or safely handled.
- Device revocation and recovery are tested.
- Deleted records do not reappear after sync/restore.

## Stage 4 — Automatic capture companion

**Objective:** Reduce ongoing user work for supported integrations.

Deliverables:

- Desktop companion and/or browser extension.
- Provider-specific adapters.
- Local background event processing.
- Offline queue and synchronization health.
- Setup wizard and capability status.
- Pausing, provider revocation, category scopes, and audit UI.

Exit criteria:

- Supported platform capture works reliably under documented permissions.
- Capture pauses correctly when disabled.
- No unrelated web activity is collected.
- Unsupported providers are clearly marked.

## Stage 5 — General availability foundation

**Objective:** Make the product understandable and dependable for non-technical users.

Deliverables:

- Polished onboarding and memory dashboard.
- Export/import and self-host documentation.
- Accessibility and usability review.
- Error recovery and support tooling.
- Independent security assessment.
- Privacy policy, terms, data processing documentation.
- Public integration matrix.
- Release automation and signed artifacts.

Exit criteria:

- First-time users can complete setup and understand what each connector can do.
- Privacy/security claims have evidence.
- Recovery, deletion, and portability are validated.

## Stage 6 — Ecosystem

Potential capabilities:

- Public SDKs and versioned open protocol.
- More provider adapters.
- Mobile clients.
- Advanced temporal knowledge graph.
- User-controlled shared/project memory.
- Self-hosted vault and enterprise deployment.
- Multi-user governance where justified.

## What not to build too early

- Do not start with dozens of provider integrations.
- Do not add a complex graph database before measuring retrieval needs.
- Do not build a multi-agent orchestration framework.
- Do not use server-side plaintext processing merely to simplify capture.
- Do not promise autonomous capture on unsupported platforms.
- Do not spend time on billing, marketing pages, or advanced analytics before the vertical slice is proven.
