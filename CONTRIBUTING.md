# Contributing to NEURON

Thanks for your interest in NEURON. The project is implementing its cloud-first personal MVP. Read the cloud-first master plan and ADR-0009 before proposing architecture changes.

## Before contributing

1. Read `AGENTS.md` and `docs/PROJECT_CONTEXT.md`.
2. Review the PRD, architecture, memory model, and security requirements.
3. Check `docs/OPEN_QUESTIONS.md` and existing ADRs before proposing a new technical direction.
4. Open an issue or discussion for substantial changes so product and security implications can be reviewed.

## License and sign-off

NEURON is licensed under the Apache License 2.0. By contributing you agree that your work is submitted under those terms.

Every commit in a pull request must carry a `Signed-off-by` line:

```
Signed-off-by: Your Name <your.email@example.com>
```

Use `git commit -s` to add it. The sign-off records that you have the right to contribute this code under the Apache License 2.0, under the terms of the [Developer Certificate of Origin](https://developercertificate.org). This is a lightweight alternative to a contributor license agreement: no extra rights are transferred, so contributions stay frictionless.

## Contribution principles

- Keep the product provider-neutral.
- Preserve user ownership and exportability.
- Do not weaken the intended client-side encryption boundary for convenience.
- Treat provider integration capabilities as evidence-based and provider-specific.
- Use synthetic data in tests and examples. Never commit real conversation transcripts or personal memory.
- Avoid unsupported security, privacy, or compatibility claims.
- Preserve source provenance and explicit/inferred distinctions in memory-related code.
- Add schema validation, tests, and migration coverage for data model changes.
- Document architectural decisions in ADRs.

## Pull requests

A pull request should:

- Explain the problem and intended outcome.
- Link relevant issue(s).
- Identify affected components and data flows.
- Include tests or explain why tests are not applicable.
- Note changes to permissions, privacy, retention, logging, or encryption.
- Update documentation and ADRs where needed.
- Avoid bundling unrelated changes.

## Security-sensitive changes

Changes involving encryption, keys, authentication, device registration, permissions, sync integrity, or sensitive-data handling require a threat-model update and specialist review. Do not introduce custom cryptographic primitives.

## Development status

ADR-0009 selects the initial cloud stack and connector strategy. Do not return to the paused local-vault/E2EE track or introduce a conflicting runtime without a new ADR. The initial cloud processes plaintext and must not be described as E2EE or zero knowledge.

---

# Development Setup

## Requirements

- Node.js 22.14 or newer (Node 24 LTS recommended).
- pnpm 10 or newer.

## Install

The repository expects pnpm 10.17.1 or newer. If the `pnpm` command already works, use it directly; Corepack is optional.

```powershell
pnpm --version
pnpm install
```

If pnpm is not available and you use Corepack, enabling its shims may require an elevated terminal because Node is often installed under `C:\\Program Files\\nodejs`. A Corepack `EPERM` error does not mean the repository or pnpm install is broken.

## Run locally

Copy `.env.example` to `.env`, configure PostgreSQL and a new Better Auth secret, then apply both schema families:

```bash
pnpm --filter @neuron/db db:migrate
pnpm --filter @neuron/api auth:migrate
```

Start the API and dashboard together:

```bash
pnpm dev
```

Or start them individually:

```bash
pnpm dev:api
pnpm dev:web
```

The API listens on `http://localhost:8787` by default. The Vite dashboard uses `http://localhost:5173` and proxies `/health` to the API.

## Validate

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

## Workspace layout

- `apps/api`: portable Hono API; Node and Workers entry points.
- `apps/web`: React/Vite dashboard shell.
- `packages/contracts`: shared Zod schemas and types.
- `packages/memory-core`: provider-neutral memory domain logic.
- `packages/sync-core`: ciphertext-only sync transport port and adapters.

Do not add Cloudflare-specific imports to `packages/*`. Runtime/platform adapters belong in `apps/*` or a dedicated adapter package.
