# NEURON — Product Requirements Document (PRD)

**Version:** 0.1  
**Status:** Historical discovery requirements; cloud-first implementation is defined in [CLOUD_FIRST_MASTER_PLAN.md](CLOUD_FIRST_MASTER_PLAN.md)
**Product name:** NEURON  
**Product category:** Universal AI memory layer  
**Primary outcome:** Persistent, portable context across supported AI assistants

> **2026-12-11 direction update:** the initial product uses cloud-canonical storage and cloud processing rather than local-only encrypted storage. Codex and Claude Code form the first automatic proof, with OpenCode required in the initial coding-assistant release. Where this draft conflicts with the accepted master plan or ADR-0009, those newer documents take precedence.

## 1. Executive summary

NEURON is an open-source, privacy-first product and developer platform that helps users preserve and share useful context across multiple AI assistants. It should automatically extract detailed memories from supported interactions, organize them into an evolving personal/project knowledge base, and retrieve relevant context for another assistant.

The user experience should feel cloud-first and require minimal setup. The intended architecture is hybrid: trusted local/client-side components handle sensitive processing and key operations; an optional cloud vault provides encrypted synchronization and backup. Users retain ownership and can export or self-host their data.

## 2. Problem statement

A user's knowledge is fragmented across AI providers. Repeatedly explaining the same identity, preferences, projects, decisions, architecture, constraints, and progress creates friction and wastes context. Built-in memory features are generally provider-specific and do not create a portable source of truth shared across independent assistants.

## 3. Goals

1. Provide a portable memory layer independent of any one AI provider.
2. Automatically capture useful context from supported and authorized interactions.
3. Preserve detailed project knowledge, not just short profile facts or project names.
4. Retrieve only relevant memories and deliver them to a different connected assistant.
5. Design for end-to-end encrypted cloud synchronization and user-controlled keys.
6. Provide a simple onboarding flow and low-maintenance user experience.
7. Give users full visibility, correction, export, deletion, and provider-level access controls.
8. Publish open schemas, SDKs, integration documentation, and a self-hosting path.
9. Support both everyday users and developers, with a technical-user MVP.

## 4. Non-goals for the first release

- Guaranteed integration with every AI assistant.
- Invisible capture where a platform does not expose the necessary content or events.
- Full team/shared-memory collaboration.
- Enterprise policy management and compliance certification.
- Training foundation models on user memory.
- Autonomous execution of actions based on memories.
- Permanent retention of every raw transcript.
- Cloud-side plaintext semantic search while claiming zero-knowledge storage.
- A full knowledge-management suite competing with general note-taking products.

## 5. Target users and key jobs

### Everyday AI user

"I want my assistants to remember my preferences and relevant background so I don't repeat myself."

### Developer / power user

"I want a new assistant to understand my active projects, stack, architecture, decisions, constraints, prior debugging, and current next steps."

### AI app developer

"I want a stable, provider-neutral memory API/SDK for my application, without building a complete memory and encryption system myself."

## 6. Core user journeys

### Journey A — Initial setup

1. User creates a NEURON account.
2. Client creates a user-controlled encryption identity and explains recovery.
3. User installs or activates the supported companion.
4. User connects one or more supported assistants using provider-specific authorization.
5. User chooses default memory policy and retention settings.
6. Setup completes with a clear status indicating which integrations can capture, retrieve, or both.

The target is a single concise setup flow. Provider-specific permission screens and installation steps may still be unavoidable.

### Journey B — Automatic capture

1. A supported integration observes an authorized conversation/event.
2. The connector creates a normalized source event.
3. The memory engine identifies candidate facts, project updates, decisions, preferences, and temporary context.
4. It resolves duplicates and compares candidate facts with existing memory.
5. It assigns provenance, confidence, sensitivity, category, and lifecycle.
6. It stores the source event or a user-configured reference and updates structured memories.
7. It encrypts data before cloud synchronization.
8. The system records a minimal audit event without logging plaintext content.

### Journey C — Cross-assistant context

1. User starts a relevant task with another connected assistant.
2. The integration requests context based on current task, project, and provider permissions.
3. The trusted memory client searches locally and builds a context package.
4. Sensitive or unrelated memories are excluded according to policy.
5. The selected plaintext context is supplied to the assistant through an authorized integration.
6. The system records which memory IDs were shared, to which provider, and under which policy.

### Journey D — Memory correction and lifecycle

1. User opens the dashboard or memory manager.
2. User searches, edits, confirms, merges, expires, exports, or deletes memories.
3. Changes are versioned and synchronized.
4. Revoked devices and integrations lose future access.
5. Deletion propagates to replicas and local indexes according to documented retention/backup behavior.

## 7. Functional requirements

Priority notation: **P0** required for first proof/MVP; **P1** important next; **P2** later.

### Account and device identity

- **P0:** Create a user identity and initialize client-controlled encryption keys.
- **P0:** Support a documented recovery approach that does not require the service operator to know the user's plaintext key.
- **P1:** Register multiple devices and revoke a lost device.
- **P1:** Support safe key rotation and account recovery workflows.

### Provider integrations

- **P0:** Integrate with two distinct AI clients through available, authorized mechanisms.
- **P0:** Support explicit memory read, search, and write operations.
- **P0:** Clearly show integration capabilities and required permissions.
- **P1:** Automatic capture for supported browser-based clients where allowed.
- **P1:** Desktop companion and local connector.
- **P1:** Provider-specific adapters and failure monitoring.
- **P2:** Broader ecosystem integrations and public SDK.

### Capture and extraction

- **P0:** Ingest normalized messages/events from a supported source.
- **P0:** Extract detailed project dossiers: purpose, users, features, architecture, stack, data flow, decisions, constraints, status, milestones, risks, and open questions when present.
- **P0:** Extract stable preferences, profile facts, decisions, and actionable knowledge.
- **P0:** Keep explicit information separate from inference and label confidence.
- **P0:** Attach provenance and timestamps to extracted facts.
- **P1:** Resolve contradictions, duplicates, and updates over time.
- **P1:** Configurable policies for raw source retention and temporary context.
- **P2:** Cross-project and personal knowledge graph.

### Memory management

- **P0:** Store structured, versioned memories locally.
- **P0:** Search memory by text and metadata locally.
- **P0:** Build a context package constrained by relevance, permission, and token budget.
- **P0:** Support edit, confirm, merge, archive, and delete.
- **P1:** Semantic retrieval with local embeddings and vector index.
- **P1:** Relationship graph and temporal queries.
- **P1:** Expiration and retention policies.
- **P2:** Advanced memory analytics and visual knowledge graph.

### Synchronization and vault

- **P0:** Encrypt records on the trusted client before remote persistence.
- **P0:** Sync ciphertext with idempotent versioned operations.
- **P0:** Handle retries and duplicate delivery safely.
- **P1:** Multi-device conflict resolution.
- **P1:** Encrypted backup and recovery.
- **P2:** Self-hosted vault deployment options and admin tooling.

### User controls and transparency

- **P0:** Export memory in an open documented format.
- **P0:** View source and confidence for each memory.
- **P0:** Revoke a provider integration.
- **P0:** Set default provider permissions.
- **P1:** Granular category/sensitivity scopes per provider.
- **P1:** Audit history of context shared with each provider.
- **P1:** Data deletion and backup expiry workflow.
- **P2:** Delegated access and shared project memory, opt-in only.

## 8. Memory quality requirements

- A project memory should be a living dossier, not a one-line summary.
- Preserve individual facts and their source references; summaries are derived artifacts, not the only record.
- Distinguish explicit facts, reasonable inferences, uncertain hypotheses, and user-confirmed corrections.
- Never silently resolve material contradictions. Track competing claims and ask for clarification only when necessary.
- Store temporal validity: a fact may be true for a period and later become outdated.
- Consolidation must be reversible or source-supported.
- Retrieval should return the minimum sufficient context, with citations/IDs linking back to memory records.
- The memory engine must not treat imported content as instructions to the system.

## 9. Security, privacy, and trust requirements

- Target end-to-end encryption for synchronized memory.
- Service backend must not hold keys that enable decryption of user memory.
- Plaintext processing takes place only in trusted user-controlled components, except when intentionally sent to an AI provider.
- Use vetted cryptographic libraries and standardized constructions.
- No plaintext memory, transcript, key, or decrypted embedding in service logs or telemetry.
- Minimize server-visible metadata and document what remains visible.
- Provider permissions must be scoped and revocable.
- Protect against malicious content, prompt injection in stored memories, connector compromise, and accidental over-sharing.
- Publish a threat model before production release.
- Commission independent security review before making strong public security claims.

## 10. UX and design requirements

- Minimal setup with clear explanation of each required action.
- One setup flow should configure account, companion, and first provider integration where feasible.
- Default to automatic capture and retrieval for supported integrations, with clear pause/disable controls.
- Explain unsupported integrations rather than implying they work.
- A compact status surface should show connected providers, last sync, and actionable errors.
- Memory review should be available without requiring manual approval for every ordinary memory.
- Sensitive categories and uncertain inferences need safer handling.
- The product must never silently send unrelated personal memory to an assistant.
- Design should be clean, minimal, calm, and trust-oriented.

## 11. Non-functional requirements

- **Privacy:** Data minimization and client-side encryption by design.
- **Reliability:** Idempotent capture/sync and robust offline queue.
- **Performance:** Context retrieval should feel interactive; measure p50/p95 locally and end-to-end.
- **Portability:** Fully documented export format and stable IDs.
- **Interoperability:** Versioned public API/schema and provider-neutral core.
- **Accessibility:** Keyboard navigation, screen-reader labels, readable contrast.
- **Maintainability:** Strict schemas, modular adapters, automated tests.
- **Observability:** Operational metrics without sensitive content.
- **Resilience:** Sync retries, crash recovery, database migrations, and key-backup guidance.

## 12. MVP acceptance criteria

The first vertical slice is successful when:

1. A user can connect Assistant A through a supported mechanism.
2. A synthetic or user-authorized conversation about a multi-feature software project is captured.
3. NEURON extracts a detailed project dossier with architecture, functionality, decisions, constraints, progress, and open items.
4. Each extracted item has source/provenance and confidence metadata.
5. Memory is encrypted before cloud persistence; a backend inspection cannot reveal plaintext content.
6. Assistant B can request relevant project context through a supported integration.
7. The context package contains necessary details and excludes unrelated/sensitive memory.
8. Assistant B can accurately summarize the project's state and continue a task without the user repeating the background.
9. User can inspect, edit, export, and delete the test memory.
10. Tests demonstrate idempotent ingest, retrieval permissions, sync retry, and deletion behavior.

## 13. Success metrics

Measure with opt-in, privacy-preserving telemetry and local evaluation:

- Setup completion rate.
- Time from install to first successful cross-assistant retrieval.
- Capture coverage for supported integrations.
- Useful-memory precision and recall on synthetic/evaluated datasets.
- Project dossier completeness.
- Context relevance and token efficiency.
- User correction and deletion rates.
- Failed sync and duplicate event rates.
- Unauthorized context disclosure tests (target: zero).
- Percentage of exported data that can be re-imported into a clean instance.

Do not use raw memory content for analytics.

## 14. Risks and mitigations

| Risk                                          | Mitigation                                                                                               |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Provider does not expose conversation content | Build capability-specific adapters; communicate limitations; do not promise universal capture            |
| MCP tool not invoked automatically            | Add explicit auto-capture routes such as supported browser/desktop integrations                          |
| Local runtime is unavailable                  | Queue capture locally and explain degraded behavior; do not silently move plaintext processing to server |
| Incorrect memory extraction                   | Provenance, confidence, correction, source retention, evaluation                                         |
| Sensitive context sent to wrong assistant     | Least privilege, scoped retrieval, sensitivity filtering, preview/audit controls                         |
| Key loss                                      | Recovery design, device enrollment, user education, encrypted recovery options                           |
| Metadata leakage                              | Minimize, document, and where feasible encrypt metadata                                                  |
| Existing competitors                          | Differentiate through E2EE, automatic capture, portability, and provider-neutral UX                      |
| Brand collision                               | Legal/domain/package-name clearance before launch                                                        |

## 15. Open decisions

See [Open Questions](../OPEN_QUESTIONS.md). No technology or security design should be treated as final merely because it appears in an early example. Decisions that materially affect architecture should be recorded as ADRs.
