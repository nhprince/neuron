# NEURON — Database Schema

> **2026-12-11:** ADR-0009 selects cloud-canonical raw conversations, memories, revisions, projects, indexes, jobs, and connector state. The ciphertext-only synchronization schema below is historical research, not the initial cloud schema. The canonical model and implementation sequence are defined in `docs/product/CLOUD_FIRST_MASTER_PLAN.md`.

**Implementation:** `packages/db`  
**Database:** Standard PostgreSQL  
**ORM:** Drizzle ORM  
**Status:** Initial schema committed; no production connection or migration applied yet.

## Design objective

The managed database is a synchronization index and ciphertext store, not a plaintext memory database. Detailed memory objects and their semantic relationships are encrypted by the trusted client. The server should not need to know whether a ciphertext represents a project, preference, person, conversation, or memory category.

## Tables

### accounts

Opaque NEURON account IDs and service timestamps. Authentication provider records remain separate.

### devices

Per-account registered devices and public keys. Public keys are not secrets. Private keys and plaintext vault keys must never be stored here.

### vault_key_envelopes

Encrypted vault-key envelopes addressed to a particular recipient device and key epoch. The service stores and forwards the envelope but cannot unwrap it.

### vault_events

Append-only encrypted event log:

- Monotonic server cursor for efficient pagination.
- Opaque client event ID for idempotency.
- Device identifier for authorization/audit.
- Envelope version.
- Ciphertext bytes and ciphertext length.

The server does not parse memory operations. Record identifiers, operation type, and payload metadata are part of the encrypted event payload. This allows device sync without requiring semantic database queries.

### encrypted_blobs

Opaque S3-compatible object references for encrypted attachments, source archives, or large memory payloads. Object keys must be random and must not contain user IDs, project names, or other personal metadata.

### sync_cursors

Per-device acknowledged sync cursor.

## Why an append-only event log?

A simple mutable "current memory row" model makes multi-device updates and conflict recovery difficult. An append-only encrypted event log allows devices to retrieve changes by cursor and perform merge/consolidation after decrypting locally. Idempotency keys make retries safe.

The client must define event versioning, replay protection, deletion semantics, and conflict resolution. The server cursor only orders sync events; it does not assert semantic truth.

## Privacy and metadata

Server-visible fields include account/device association, random event IDs, event cursor, ciphertext size, and server timestamps. These can reveal usage patterns. Minimize and document metadata; consider padding/batching if traffic analysis becomes a material threat.

Do not add plaintext memory text, project names, conversation titles, memory categories, tags, or semantic embeddings to the managed schema.

## Local development

Start standard PostgreSQL:

```bash
docker compose up -d postgres
```

Set `DATABASE_URL` using the provided local connection string in `.env.example`. Generate and apply migrations only after reviewing them:

```bash
pnpm --filter @neuron/db db:generate
pnpm --filter @neuron/db db:migrate
```

No production database has been provisioned or connected by this repository change.
