# Contributing to NEURON

Thanks for your interest in NEURON. The project is currently in a documentation-first discovery phase.

## Before contributing

1. Read `AGENTS.md` and `docs/PROJECT_CONTEXT.md`.
2. Review the PRD, architecture, memory model, and security requirements.
3. Check `docs/OPEN_QUESTIONS.md` and existing ADRs before proposing a new technical direction.
4. Open an issue or discussion for substantial changes so product and security implications can be reviewed.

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

No production stack has been selected yet. Do not introduce a framework or infrastructure dependency as if it were already approved. Propose material stack choices with a short ADR or technical spike first.
