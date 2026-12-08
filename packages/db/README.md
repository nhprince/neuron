# NEURON Database Schema

This package defines portable PostgreSQL tables using Drizzle ORM.

## Privacy boundary

The database schema is intentionally designed around encrypted sync events:

- The server stores opaque ciphertext, envelope versions, device identifiers, and monotonic cursors.
- It does not store searchable memory text, project names, memory categories, plaintext transcripts, or semantic embeddings.
- Device public keys may be stored. Device private keys and plaintext vault keys must never be stored.
- Encrypted attachments/source archives are stored as objects in S3-compatible storage; PostgreSQL keeps only opaque object references and ciphertext sizes.

This schema does not itself implement encryption or authentication. Do not send plaintext to these tables. The E2EE protocol and key recovery remain separate security-critical work.

## Tables

- `accounts`: opaque NEURON account IDs.
- `devices`: registered device public keys and revocation state.
- `vault_key_envelopes`: encrypted vault-key material addressed to a specific device.
- `vault_events`: append-only encrypted sync event log with idempotency keys and monotonic cursors.
- `encrypted_blobs`: opaque S3-compatible object references and sizes.
- `sync_cursors`: per-device acknowledged sync position.

## Migrations

Set `DATABASE_URL` to a standard PostgreSQL connection string, then run:

```bash
pnpm --filter @neuron/db db:generate
pnpm --filter @neuron/db db:migrate
```

The default config points to a local development Postgres endpoint if no environment variable is supplied. Never use production credentials in local shell history or commit secrets.

## Portability

Only standard PostgreSQL types, indexes, and constraints are used. The schema does not depend on Neon-only extensions, branches, functions, or authentication tables. It can be migrated to another standard PostgreSQL provider using ordinary database backup/restore plus migration review.
