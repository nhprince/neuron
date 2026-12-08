# ADR-0001: Hybrid Architecture with Trusted-Client Memory Processing

- **Status:** Accepted as product direction; implementation details open
- **Date:** 2026-12-03
- **Decision owners:** NEURON maintainers

## Context

NEURON aims to feel like a cloud-first product with one-time setup and automatic memory capture/synchronization. At the same time, the user requires complete ownership and wants the managed service to store only encrypted memory.

Pure cloud processing is operationally convenient but puts plaintext memory in a server-controlled execution environment if the cloud extracts, embeds, indexes, or retrieves memories. That conflicts with a strong zero-knowledge/E2EE goal.

Purely local operation improves user control but makes multi-device sync, backup, onboarding, and access from remote AI clients more difficult.

## Decision

Adopt a **hybrid architecture with a cloud-first user experience**:

- Trusted user-controlled components handle plaintext memory processing and cryptographic key operations.
- Cloud service provides account/device coordination and encrypted synchronization/backup.
- Cloud stores ciphertext and only the minimum necessary operational metadata.
- AI provider integrations receive only selected context through authorized delivery.
- Local storage and retrieval should remain useful when offline.

The user should not have to choose among infrastructure modes during initial onboarding. Self-hosting and local-only options can be provided as advanced paths.

## Rationale

This balances the desired convenience with the privacy objective better than either pure cloud or pure local architecture. It also creates a clear security boundary for extraction, indexing, retrieval, and synchronization.

## Consequences

### Positive

- Managed cloud does not need plaintext memory access.
- Multi-device synchronization is possible.
- Local processing can support offline use.
- Open-source clients and self-hosting can reinforce user control.

### Negative / trade-offs

- Requires a companion runtime or trusted client path.
- Browser/desktop integrations increase support and maintenance burden.
- Remote AI clients may call MCP servers from provider infrastructure, complicating local decryption.
- Local embeddings and extraction may increase CPU, memory, and battery use.
- Key recovery and device enrollment become core product features.

## Constraints

- MCP is not universal conversation capture.
- No server-side plaintext semantic search under the E2EE claim unless a separately reviewed privacy-preserving approach is adopted.
- No cloud model extraction unless the user explicitly accepts that processor's access to plaintext.
- Context intentionally sent to an AI provider is visible to that provider.

## Revisit when

- The first two provider integrations are selected.
- A working remote-client-to-trusted-client context path is proven.
- The key hierarchy and recovery design are reviewed.
- User research demonstrates whether local companion onboarding meets the simplicity goal.
