# NEURON Cloud Database

This package defines NEURON's canonical cloud PostgreSQL schema, Node database adapter, and durable ingestion service.

## Cloud boundary

The initial cloud stores raw source conversations, structured memories, revisions, evidence, projects, and processing metadata in plaintext. It is not an E2EE schema. Access must be protected by authenticated, tenant-scoped application queries and conventional database/provider protections.

Do not write operational logs containing source text, memory content, access tokens, keys, or full context packets. Earlier ciphertext-only vault tables remain in git history and are not part of this initial cloud schema.

## Tables

- `accounts`: application-owned account identity.
- `connectors`: provider/surface installations, verified capabilities, status, and revocation.
- `connector_credentials`: scoped SHA-256 credential hashes, expiry, last-use, and revocation; never plaintext secrets.
- `projects`: user-owned project identities.
- `conversations`: provider conversations and connector-supplied project hints.
- `source_messages`: canonical raw messages, content hashes, and provider-scoped idempotency keys.
- `extraction_jobs`: transactional memory-extraction outbox with retry state.
- `extraction_runs`: model, prompt/schema versions, status, and lineage.
- `memories`: stable memory identity and current revision pointer.
- `memory_revisions`: immutable content, confidence, sensitivity, lifecycle, and temporal state.
- `memory_evidence`: revision-to-source evidence with optional excerpts/offsets.
- `conversation_projects`: explicit, connector, or model project association.
- `context_deliveries`: request metadata, delivered memory/source IDs, token counts, and omissions without duplicating full context packets.

Full-text/`pgvector` indexes are deferred until the embedding profile is selected; lexical/project retrieval and delivery audit are already implemented.

## Backup and restore

`CloudBackupService` exports versioned, account-bound JSON with raw sources, projects, memories, revisions, evidence, delivery metadata, and extraction runs. It excludes sessions, OAuth tokens, and connector credential hashes. Restore is account-scoped, foreign-key ordered, conflict-ignoring, and idempotent; existing records are preserved and restored connectors are paused. Extraction jobs are not requeued automatically.

## Durable ingestion

`CloudIngestionService`:

- Verifies that the authenticated connector matches the provider, surface, and installation identity.
- Rejects paused/revoked/mismatched connectors.
- Stores raw source messages and pending extraction jobs in one transaction.
- Uses database uniqueness and `ON CONFLICT` for retry/concurrent-delivery safety.
- Returns the original receipt for duplicates.
- Rejects idempotency-key reuse with different content.
- Scopes idempotency by account and connector.

The caller must derive `accountId` and `connectorId` from verified server-side credentials. Do not pass untrusted ownership claims directly from a request body.

## Migrations

The initial migration is checked in under `migrations/`. After changing the schema, review the generated diff:

```bash
pnpm --filter @neuron/db db:generate
```

Apply reviewed migrations to a configured standard PostgreSQL database:

```bash
pnpm --filter @neuron/db db:migrate
```

The default config points to the local endpoint in `compose.yaml` when `DATABASE_URL` is absent. Never commit credentials or place production secrets in shell history.

## Validation

The ingestion integration tests run the checked-in migration against embedded PGlite and exercise the same Drizzle operations used by the Node PostgreSQL adapter. This keeps CI independent of Docker while testing actual SQL constraints, transactions, and rollback behavior.

```bash
pnpm exec vitest run packages/db/src/ingestion.test.ts
```

Production and staging must additionally run migration and connectivity checks against the selected managed PostgreSQL service before deployment.
