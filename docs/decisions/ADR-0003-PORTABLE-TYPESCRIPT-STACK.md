# ADR-0003: Portable TypeScript Stack

- **Status:** Accepted for the initial implementation
- **Date:** 2026-12-03

## Decision

Use a TypeScript-first pnpm monorepo with provider-neutral packages and thin runtime adapters.

### Application stack

| Layer                     | Selection                                          | Reason                                                                         |
| ------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------ |
| Language                  | TypeScript, strict mode                            | Shared contracts and domain logic across browser, Node, and Workers            |
| Monorepo                  | pnpm workspaces                                    | Lightweight workspace structure without requiring a task orchestrator at MVP   |
| Dashboard                 | React + Vite                                       | SPA deployment, simple static build, broad ecosystem                           |
| API framework             | Hono                                               | Web-standard Request/Response API; supports Workers and Node adapters          |
| Validation                | Zod                                                | Runtime validation at untrusted boundaries                                     |
| Database                  | PostgreSQL                                         | Portable relational database; no SQLite-only schema dependency                 |
| ORM/migrations            | Drizzle ORM                                        | TypeScript schema and explicit SQL migrations                                  |
| Worker DB driver          | node-postgres (`pg`) through Cloudflare Hyperdrive | Officially supported and recommended by Hyperdrive documentation               |
| Node DB driver            | node-postgres using standard `DATABASE_URL`        | Same PostgreSQL schema outside Cloudflare                                      |
| Blob storage              | S3-compatible adapter                              | Move between Neon Object Storage, R2, S3, B2, or another compatible service    |
| Browser extension         | WXT + TypeScript                                   | Provider-specific browser integrations; narrow host permissions                |
| Desktop companion (later) | Tauri 2 + Rust shell + shared TypeScript UI/core   | Local trusted runtime and OS key-store integration                             |
| Tests                     | Vitest                                             | Unit and integration tests for portable packages                               |
| Authentication (later)    | Better Auth, backed by PostgreSQL                  | Open-source, application-controlled auth; auth remains separate from E2EE keys |

## Runtime architecture

The core domain packages must not import Cloudflare, Node server, browser extension, or vendor database SDKs.

- `packages/contracts`: provider-neutral runtime schemas and shared types.
- `packages/memory-core`: pure memory/domain operations, ranking, dossier construction, and context packing.
- `packages/storage-ports`: repository and blob-store interfaces.
- `packages/crypto`: future client-side crypto envelope and key-management implementation, only after a dedicated security ADR.
- `apps/api`: Hono application with deployment adapters.
- `apps/web`: React/Vite dashboard.
- `apps/extension`: WXT browser extension and provider-specific site adapters.
- `apps/companion`: future local trusted runtime and desktop shell.

## API portability

The same Hono application should expose:

- a Cloudflare Workers entry point for initial hosting;
- a Node.js entry point using `@hono/node-server` for Railway, Render, a VPS, or another container host.

The application layer must not depend on Cloudflare-specific bindings. Put Cloudflare-specific storage, queues, and database connection code behind adapters.

## Database

Use PostgreSQL rather than D1 as the canonical database. D1 is attractive for early Cloudflare-only development but uses SQLite semantics and would create an unnecessary database migration if NEURON later moves to a conventional Postgres host.

Use Drizzle with standard Postgres migrations. Do not depend on Neon-only SQL extensions, Neon Auth tables, or Neon Functions for core business logic.

## Object storage

Use only a documented S3-compatible subset through a `BlobStore` port. The first implementation may use Neon Object Storage, but application code must not import Neon-specific SDKs or assume branch semantics. Store encrypted large source archives and attachments as objects; keep searchable metadata and object references in PostgreSQL.

## Memory processing

Memory extraction, local indexing, ranking, decryption, and context assembly belong in the trusted client. The API receives opaque ciphertext for sync. A hosted LLM must not become a hidden plaintext processor. Provide an extraction interface so local models or a user-selected inference provider can be added with an explicit privacy boundary.

## Choices intentionally deferred

- Exact React router and component library.
- Production auth provider configuration and OAuth providers.
- Encryption algorithm, key hierarchy, recovery, and envelope format.
- Local embedding model and vector index.
- Queue implementation.
- Desktop packaging and operating-system keychain.
- Billing provider.
- First two AI-site adapters.

These are not needed to prove the first memory-core milestone and should be selected through implementation spikes and ADRs.

## Consequences

### Positive

- Most application/domain code is portable.
- Cloudflare gives a generous free edge/static hosting entry point.
- Neon supplies standard Postgres and S3-compatible object storage.
- A Node container can replace the Worker without rewriting routes or domain logic.
- PostgreSQL and S3-compatible APIs are understood by many hosting providers.

### Trade-offs

- Cloudflare bindings still require a small platform adapter.
- Hyperdrive and a regional Postgres database add network/placement considerations.
- Browser adapters are site-specific and can break when provider UIs change.
- Tauri adds a Rust toolchain and should be delayed until the trusted runtime requires it.
