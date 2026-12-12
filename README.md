# NEURON

**One memory. Every intelligence.**

NEURON is an open-source, privacy-first memory layer designed to help people carry useful context across the AI assistants they use.

It aims to capture meaningful knowledge from supported AI interactions, organize it into a durable personal memory, and make relevant context available to other connected assistants—with user ownership, portability, and strong encryption as foundational principles.

> **Accepted direction (2026-12-11):** cloud-canonical memory with official lifecycle hooks, plugins, MCP, SDK, and browser connectors. The cloud stores raw sources, structured memories, revisions, projects, and indexes. Codex and Claude Code form the first automatic proof, with OpenCode required in the initial coding-assistant release. Read the [cloud-first master plan](docs/product/CLOUD_FIRST_MASTER_PLAN.md) and [ADR-0009](docs/decisions/ADR-0009-CLOUD-CANONICAL-MEMORY.md). The current code is still an earlier preview and does not yet implement this cloud architecture.

## Why NEURON?

People increasingly work across multiple AI assistants. Each assistant sees only part of the user's history, preferences, decisions, and ongoing projects. Users must repeatedly explain the same context, while valuable knowledge becomes fragmented across providers.

NEURON explores an independent memory layer so supported assistants can work from a consistent, user-controlled context.

## Product principles

- **User-owned:** Users control their memory, export it in documented formats, and can move away from NEURON without vendor lock-in.
- **Privacy-first:** Design toward end-to-end encryption, with keys controlled by the user and plaintext processing confined to explicitly trusted endpoints.
- **Automatic by default:** After a one-time setup and provider-specific authorization, supported integrations should capture, organize, and retrieve useful context with minimal ongoing user effort.
- **Useful, not exhaustive:** Preserve meaningful facts, project details, decisions, constraints, and evolving state—not indiscriminately every token forever.
- **Transparent:** Every memory should have provenance, timestamps, confidence, lifecycle state, and understandable controls.
- **Interoperable:** Build around open formats, documented APIs, MCP where appropriate, and provider-specific adapters where necessary.
- **Honest about boundaries:** No integration can capture data a provider does not expose. No vault can prevent a connected AI provider from seeing context intentionally sent to it.

## Intended experience

1. Create a NEURON cloud account.
2. Run the guided connector setup or add NEURON through a supported MCP/plugin/extension flow.
3. Grant only the permissions required by the selected integration.
4. NEURON durably stores authorized source events and extracts detailed memories in the cloud.
5. When another connected assistant needs context, NEURON retrieves only relevant information and supplies it through the best supported path.
6. The user can inspect evidence, correct, export, restrict, or delete memories at any time.

The initial managed cloud processes plaintext memory and is not marketed as E2EE or zero knowledge. Local devices hold only tokens, short-lived caches, and pending outbound events; they are not the canonical memory store.

## Initial scope

The first milestone is a reliable cloud vertical slice:

- Capture a real Codex conversation through official lifecycle hooks.
- Persist raw messages durably before asynchronous extraction.
- Extract a detailed, structured project memory with source references and immutable revisions.
- Connect Claude Code and supply relevant project context through its official lifecycle hooks.
- Demonstrate automatic continuity without manual memory-tool invocation or dossier copying.
- Add OpenCode through its verified plugin API in the initial coding-assistant release, then expose hosted MCP and additional major coding-assistant adapters.

## Documentation

- **[Cloud-first master plan](docs/product/CLOUD_FIRST_MASTER_PLAN.md)**
- **[Connector strategy and capability register](docs/architecture/CONNECTOR_STRATEGY.md)**
- **[ADR-0009: cloud-canonical memory](docs/decisions/ADR-0009-CLOUD-CANONICAL-MEMORY.md)**
- [Product requirements](docs/product/PRD.md)
- [Project vision and principles](docs/vision/PRODUCT_VISION.md)
- [Personas and user journeys](docs/product/USER_PERSONAS_AND_JOURNEYS.md)
- [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Hosting and scaling strategy](docs/architecture/HOSTING_AND_SCALING.md)
- [Database schema](docs/architecture/DATABASE_SCHEMA.md)
- [Design system](DESIGN.md)
- [Stitch handoff archive](docs/design/STITCH_HANDOFF_V1/) (UX/screen reference)
- [Deployment guide](docs/architecture/DEPLOYMENT.md)
- [Memory model and lifecycle](docs/architecture/MEMORY_MODEL.md)
- [Security and privacy requirements](docs/security/SECURITY_AND_PRIVACY.md)
- [Integrations and capture constraints](docs/architecture/INTEGRATIONS.md)
- [Roadmap](docs/product/ROADMAP.md)
- [Competitive landscape](docs/research/COMPETITIVE_LANDSCAPE.md)
- [Platform capability notes](docs/research/PLATFORM_CAPABILITY_NOTES.md)
- [Project context for future sessions](docs/PROJECT_CONTEXT.md)
- [Glossary](docs/GLOSSARY.md)
- [Open questions](docs/OPEN_QUESTIONS.md)
- [Architecture decision records](docs/decisions/)
- [Stack decision (ADR-0003)](docs/decisions/ADR-0003-PORTABLE-TYPESCRIPT-STACK.md)
- [Free-first hosting decision (ADR-0004)](docs/decisions/ADR-0004-FREE-FIRST-HOSTING-AND-MIGRATION.md)
- [Trusted-client processing decision (ADR-0005)](docs/decisions/ADR-0005-TRUSTED-CLIENT-EXTRACTION.md)
- [NEURON-owned UI direction (ADR-0006)](docs/decisions/ADR-0006-STITCH-LED-PRODUCT-UX.md)

## Initial technology direction

NEURON uses a TypeScript-first pnpm monorepo, React/Vite dashboard, Hono on Node.js, Better Auth, Neon PostgreSQL/Drizzle with full-text search and `pgvector`, provider-neutral connectors, and WXT for browser integrations. The portable Node runtime comes first; Cloudflare Workers remains a possible future adapter. Cloudflare R2 is not approved. See [ADR-0009](docs/decisions/ADR-0009-CLOUD-CANONICAL-MEMORY.md).

## Current implementation

The repository currently contains the earlier preview foundation: shared Zod contracts, provider-neutral memory operations, deterministic extractors, project dossier and lexical context builders, lifecycle management, local IndexedDB experiments, a Hono shell with in-memory sync transport, an initial Drizzle schema, a responsive React preview, and Protocol V1 research. Those local-preview and ciphertext-sync experiments are not the accepted cloud runtime.

Implementation has started on the cloud walking skeleton defined in the master plan: canonical cloud schema/migrations, durable idempotent ingestion, authentication, cloud extraction, evidence/revisions, retrieval/context, and then Codex, Claude Code, and OpenCode connectors. See [implementation status](docs/architecture/IMPLEMENTATION_STATUS.md) for the verified code state and [the connector register](docs/architecture/CONNECTOR_STRATEGY.md) for planned versus verified integrations.

## Status and non-goals

NEURON does not claim universal compatibility, identical automation on every assistant, E2EE, zero-knowledge processing, or lossless recovery without backups. Automatic behavior is offered only through verified lifecycle hooks, plugins, SDKs, or authorized extensions; MCP-only and manual paths are labeled separately.

The initial release is not intended to replace the underlying AI assistants, train foundation models on user memories, sell personal data, or retain every raw conversation indefinitely.

## Contributing

The project is in its early implementation phase. Read the PRD, security requirements, implementation status, and open questions before proposing implementation choices. Security-sensitive changes require threat-model review and tests; cryptographic primitives must not be invented or implemented casually.

## License

NEURON is open-source software licensed under the **Apache License 2.0**. See [LICENSE](LICENSE) for the full terms.

In plain terms: you can use, modify, distribute and build on this code commercially or otherwise, including inside a closed-source product, provided you keep the copyright and license notices and state what you changed. The license also includes an explicit grant of patent rights from contributors, and that grant ends for anyone who sues you claiming the work infringes a patent.

Contributions are accepted under the same license; see [CONTRIBUTING.md](CONTRIBUTING.md) for the sign-off process.
