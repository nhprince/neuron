# NEURON — System Architecture

**Status:** Historical architecture proposal; superseded for the initial product by [ADR-0009](../decisions/ADR-0009-CLOUD-CANONICAL-MEMORY.md)

**Current architecture direction:** Cloud-canonical storage and processing with capability-specific connectors, defined in [CLOUD_FIRST_MASTER_PLAN.md](../product/CLOUD_FIRST_MASTER_PLAN.md)

> The trusted-client/E2EE material below is retained for future research. It is not the initial implementation architecture. Local replicas are not the canonical store, and the initial cloud does not claim E2EE.

## 1. Design objective

Give users a cloud-first-feeling service while keeping memory content and cryptographic keys under user control. The cloud is a synchronization and account service, not a plaintext memory processor.

The architecture must support several integration styles because no single protocol provides automatic access to every assistant's full conversation stream.

## 2. Logical components

### A. Provider adapters

A provider adapter connects one AI application to NEURON. It normalizes provider-specific events, permissions, identifiers, timestamps, and errors.

Possible adapter types:

- MCP client/server integration where supported.
- Browser extension content adapter for specific supported web applications, subject to their terms and user permissions.
- Desktop companion adapter for local applications and supported local APIs.
- Native provider API adapter where the provider makes the relevant data and authorization available.
- NEURON SDK for third-party AI applications.

Each adapter declares capabilities explicitly:

- `capture_conversation`
- `capture_selected_content`
- `retrieve_context`
- `write_memory`
- `read_memory`
- `stream_events`
- `background_operation`

Capabilities must be tested and visible. A connected MCP server does not automatically mean the client exposes every conversation message.

### B. Trusted Memory Companion

The companion is the trusted execution boundary for sensitive operations. It may be implemented as a desktop runtime, browser extension, local service, or a combination.

Responsibilities:

- Receive authorized conversation events.
- Normalize and deduplicate source events.
- Run memory extraction and consolidation.
- Maintain local encrypted database and local search index.
- Encrypt records before remote upload.
- Decrypt authorized remote records.
- Resolve local context retrieval.
- Enforce per-provider access policy.
- Build context packages.
- Manage device keys and recovery operations.
- Queue and retry synchronization.

The companion should have a small, auditable permission surface. A browser extension should use narrow host permissions and avoid collecting unrelated browsing activity.

### C. Memory Engine

Provider-neutral domain logic:

- Source event parser.
- Fact and entity extraction.
- Project dossier extraction.
- Preference/profile extraction.
- Decision and constraint extraction.
- Temporal update and contradiction detection.
- Deduplication and consolidation.
- Confidence and sensitivity classification.
- Provenance tracking.
- Context ranking and packing.
- Memory lifecycle management.

Model-based extraction is fallible. Use schema validation, source grounding, explicit/inferred distinction, and evaluation. Never treat imported content as executable instructions.

### D. Local Memory Store

Stores the user's usable memory on the trusted device:

- Encrypted source events or source references.
- Structured memory records.
- Memory versions.
- Relationship edges.
- Local embeddings and indexes.
- Sync queue and conflict metadata.

The local database should be encrypted at rest with keys protected by the platform keystore where available. Local encryption is separate from remote E2EE; both need explicit design.

### E. Cloud Vault and Sync API

The cloud service should handle:

- Account and device registration metadata.
- Opaque encrypted record upload/download.
- Version and tombstone synchronization.
- Encrypted backup storage.
- Rate limits, abuse prevention, and billing.
- Connector registry/configuration metadata.
- Minimal operational telemetry.

The cloud should not receive memory plaintext or user-decryption keys. Server-visible metadata can still reveal patterns; minimize and document it. Opaque identifiers, timing, record counts, sizes, and device relationships may remain visible unless additional protection is implemented.

### F. Context Delivery

A context request includes:

- Requesting integration identity.
- User and device session.
- Current task or query supplied by the integration.
- Project or scope hints when available.
- Token budget.
- Allowed memory categories.
- Sensitivity policy.

The trusted client retrieves and decrypts relevant memory, filters it, and creates a context packet. Plaintext context is passed only to the requesting assistant through a deliberate authorized channel.

## 3. High-level flows

### Capture flow

1. Provider adapter receives an authorized event.
2. Adapter validates source identity and normalizes the event.
3. Event receives a stable source ID and idempotency key.
4. Memory engine extracts candidate memory items and supporting spans.
5. Candidate items are validated against schemas and existing memory.
6. Confidence, sensitivity, temporal validity, provenance, and lifecycle are assigned.
7. Local store persists the event and memory versions according to retention policy.
8. Trusted client encrypts sync records using the user's key hierarchy.
9. Cloud receives ciphertext and minimal required metadata.
10. Sync state is acknowledged and locally checkpointed.

### Retrieval flow

1. Integration receives a task or explicit context request.
2. Integration authenticates to the user's trusted client or approved local/remote bridge.
3. Request scope and policy are validated.
4. Local index retrieves candidate memories.
5. Ranking considers relevance, recency, confidence, project relationship, and sensitivity.
6. Policy filters unauthorized or unrelated items.
7. Context packer builds a token-budgeted answer-ready package with source identifiers.
8. User/provider-specific delivery happens through the supported adapter.
9. Audit log records which memory IDs were shared, not their plaintext contents.

### Sync flow

1. Local client batches versioned encrypted records.
2. Sync API checks device authorization, schema compatibility, quotas, and idempotency.
3. Server stores opaque ciphertext and version metadata.
4. Other authorized devices download ciphertext.
5. Trusted device decrypts and validates records.
6. Merge logic handles versions, tombstones, and conflict records.
7. Local index is rebuilt or incrementally updated.

## 4. Security boundaries

- Provider boundary: provider sees conversation content and any context deliberately sent to it.
- Browser/desktop boundary: a compromised client can read plaintext available to it.
- Trusted client boundary: memory decryption and sensitive processing occur here.
- Cloud service boundary: intended to see ciphertext and minimal operational metadata only.
- User device boundary: physical/device compromise can expose unlocked memory.
- Third-party model boundary: if extraction uses a hosted LLM, source text may be sent to that model provider. For strict privacy, use a local model or an explicitly consented processing provider and disclose this clearly.

## 5. Deployment model

### Phase 1: local-first prototype

- Local runtime and encrypted local store.
- One or two integration adapters.
- Manual or local sync stub.
- Synthetic datasets for evaluation.

### Phase 2: encrypted cloud vault

- Account and device registration.
- Ciphertext-only blob/record storage.
- Versioned sync and tombstones.
- Encrypted backups and recovery process.

### Phase 3: multi-device companion

- Device enrollment and revocation.
- Conflict-safe synchronization.
- Desktop and browser clients.
- Health status and sync observability.

### Phase 4: ecosystem

- Stable SDK and public memory protocol.
- More provider adapters.
- Self-hosted vault.
- Admin and enterprise capabilities where justified.

## 6. Architectural constraints

1. Do not move plaintext memory processing to the cloud merely to make integrations easier.
2. Do not claim zero-knowledge if the service has access to decryption keys or plaintext.
3. Do not claim server-side semantic search over ciphertext without a separately specified and reviewed privacy-preserving search design.
4. Browser DOM capture is provider-specific and fragile; implement adapters independently and test them continuously.
5. An MCP client may invoke tools on demand and may not expose conversation history. Design capture and retrieval separately.
6. Remote MCP integrations may execute in provider infrastructure. If a user-controlled client must decrypt memory, use a supported local bridge/tunnel or another explicit trusted-client mechanism. Never silently decrypt on an untrusted server.
7. All memory and sync schemas must be versioned.

## 7. Observability without content collection

Collect only what is needed for service health, such as sync success/failure, latency, client version, error class, encrypted payload size, and coarse feature usage. Never send memory text, transcripts, decrypted embeddings, cryptographic keys, or recovery material to telemetry.
