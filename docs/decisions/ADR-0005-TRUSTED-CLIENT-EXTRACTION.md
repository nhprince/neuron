# ADR-0005: Memory Extraction and Retrieval Run in the Trusted Client

- **Status:** Accepted as product/security direction
- **Date:** 2026-12-03

## Context

NEURON's product promise includes client-side encryption and a vault that stores ciphertext only. However, useful automatic memory needs extraction, deduplication, embeddings, ranking, and context assembly. If those operations run in a NEURON-controlled cloud process, the process must receive plaintext, which contradicts the intended zero-knowledge vault boundary.

## Decision

The default E2EE mode places plaintext memory operations in the trusted user-controlled client:

- conversation capture from authorized integrations;
- memory extraction and consolidation;
- local index and embedding generation;
- semantic/lexical retrieval;
- decryption and permission filtering;
- context packet construction;
- encryption before cloud synchronization.

The cloud service handles authentication/account metadata, opaque ciphertext synchronization, encrypted object storage, device metadata, and non-content operational telemetry.

## Model inference policy

Define a provider-neutral `MemoryExtractor` interface. Initial development should use deterministic test fixtures and synthetic conversations. Production adapters may include:

1. a local model running on the user's device;
2. a model explicitly selected/configured by the user, with a clear disclosure that the inference provider receives plaintext source material;
3. a future NEURON-hosted inference option only as an explicitly separate trust mode, never silently under the E2EE-only promise.

No default cloud LLM extraction is allowed while describing the hosted vault as unable to read memory.

## Consequences

- The client may need device-specific performance optimization.
- Local model size and hardware availability need research.
- BYO inference may reduce onboarding simplicity.
- A cloud convenience mode may be offered only with a clear, informed privacy trade-off.
- The same extraction interface can support different local/remote implementations without changing core memory schemas.

## Revisit when

A local model evaluation has been completed across low-end laptops, mobile devices, and desktop hardware, and when user research measures whether users accept optional inference-provider configuration.
