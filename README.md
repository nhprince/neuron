# NEURON

**One memory. Every intelligence.**

NEURON is an open-source, privacy-first memory layer designed to help people carry useful context across the AI assistants they use.

It aims to capture meaningful knowledge from supported AI interactions, organize it into a durable personal memory, and make relevant context available to other connected assistants—with user ownership, portability, and strong encryption as foundational principles.

> **Project status:** Early implementation foundation. Core contracts, memory orchestration, context retrieval, database schema, API shell, responsive frontend foundation, and CI exist. The ciphertext-only IndexedDB store adapter is implemented but not connected to the app; production encryption, user-facing persistent memory, cloud sync, and provider integrations are not implemented yet.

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

1. Create a NEURON account and establish a recoverable encryption identity.
2. Install or activate the NEURON companion and connect supported assistants.
3. Grant clearly scoped permissions to each integration.
4. NEURON automatically extracts and maintains useful memories where the integration permits it.
5. When another connected assistant needs context, NEURON retrieves only relevant information and supplies it through an authorized path.
6. The user can inspect, correct, export, restrict, or delete their memories at any time.

The target is a cloud-first-feeling hybrid experience: local/trusted processing for sensitive memory operations, with optional encrypted cloud synchronization for availability and multi-device use. The setup should hide unnecessary infrastructure choices from ordinary users.

## Initial scope

The first milestone is a reliable vertical slice:

- Capture a supported conversation or explicit conversation event.
- Extract a detailed, structured project memory with source references.
- Persist it locally and encrypt it before remote synchronization.
- Connect a second supported assistant.
- Retrieve a relevant project context package within the second assistant's context budget.
- Demonstrate that the second assistant can accurately continue the work without the user repeating the project background.

## Documentation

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

NEURON uses a TypeScript-first pnpm monorepo, React/Vite dashboard, Hono API, PostgreSQL/Drizzle, Cloudflare Workers, Neon Postgres/Object Storage, and provider-neutral adapters. See the [stack ADR](docs/decisions/ADR-0003-PORTABLE-TYPESCRIPT-STACK.md) and [hosting plan](docs/architecture/HOSTING_AND_SCALING.md).

## Current implementation

The local web preview serves the public marketing entry at `http://localhost:5173/` and the workspace at `http://localhost:5173/app`. Main routes are `/app/memory`, `/app/projects/neuron`, `/app/connections`, and `/app/privacy`. The Memory Library and Project Dossier use the real memory-domain service and retrieval/dossier builders over synthetic in-memory development records. Changes reset on refresh; no personal data is stored. Authentication, user-facing encrypted persistence, and provider integrations are not wired yet. A standalone IndexedDB adapter accepts ciphertext envelopes only; it is not connected until a reviewed production cipher is available.

The repository now includes a pnpm/TypeScript workspace, shared Zod contracts, a provider-neutral memory engine with evidence validation and idempotent ingestion, versioned memory management with lifecycle/tombstone operations, project dossier assembly, context ranking/packing, an encrypted local repository boundary with injected cipher and storage ports, a ciphertext-only Drizzle PostgreSQL schema, a Hono API with Worker/Node entry points, a responsive React/Vite frontend foundation with a public landing entry and workspace routes, Docker/Compose development files, GitHub Actions CI, and an archived Google Stitch handoff retained as a UX reference. See [implementation status](docs/architecture/IMPLEMENTATION_STATUS.md) for what is and is not implemented.

## Status and non-goals

NEURON is not currently claiming universal compatibility, invisible capture on every chatbot, zero-knowledge processing by an untrusted cloud service, or the ability to recover lost encryption keys without a recovery mechanism. Those are design constraints to solve and validate—not claims to market prematurely.

The initial release is not intended to replace the underlying AI assistants, train foundation models on user memories, sell personal data, or retain every raw conversation indefinitely.

## Contributing

The project is in its early implementation phase. Read the PRD, security requirements, implementation status, and open questions before proposing implementation choices. Security-sensitive changes require threat-model review and tests; cryptographic primitives must not be invented or implemented casually.

## License

NEURON is open-source software licensed under the **Apache License 2.0**. See [LICENSE](LICENSE) for the full terms.

In plain terms: you can use, modify, distribute and build on this code commercially or otherwise, including inside a closed-source product, provided you keep the copyright and license notices and state what you changed. The license also includes an explicit grant of patent rights from contributors, and that grant ends for anyone who sues you claiming the work infringes a patent.

Contributions are accepted under the same license; see [CONTRIBUTING.md](CONTRIBUTING.md) for the sign-off process.
