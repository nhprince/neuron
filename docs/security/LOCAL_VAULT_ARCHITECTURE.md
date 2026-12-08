# NEURON Local Vault — Security and Cryptographic Architecture

- **Status:** Architecture direction selected; protocol implementation blocked pending independent review
- **Decision:** See [ADR-0007](../decisions/ADR-0007-LOCAL-VAULT-KEY-HIERARCHY.md)
- **Protocol V1 draft:** [Byte format and test plan](LOCAL_VAULT_PROTOCOL_V1.md); [machine-readable vectors](vectors/local-vault-v1.json)
- **Scope:** Browser-first local vault, future desktop companion, optional encrypted synchronization

> This is an architecture decision and implementation specification outline, not a security audit or proof that NEURON currently encrypts user data. The existing IndexedDB adapter stores opaque ciphertext bytes but does not encrypt them. Do not connect real user memories until the release gates below are met.

## 1. Security goals

1. Encrypt memory before durable local storage or cloud upload.
2. Keep plaintext memory, source transcripts, decrypted embeddings, and vault keys in trusted user-controlled runtimes.
3. Keep account authentication separate from memory decryption and recovery.
4. Support explicit recovery and future device enrollment without giving the service decryption keys.
5. Authenticate ciphertext and its context; reject tampering, stale versions, and malformed envelopes.
6. Preserve tombstone and provenance semantics through local persistence, backups, and future sync.
7. Minimize and document metadata exposed to local storage, the cloud service, and integrations.

## 2. Threat model and limitations

### In scope

- Disclosure of cloud database, object storage, backups, or sync traffic.
- Network modification, ciphertext tampering, replay, and stale updates.
- Stolen account credentials without vault recovery material.
- Lost or stolen devices and explicit device revocation.
- Malicious integrations requesting unauthorized memory.
- Memory poisoning, prompt injection, and fabricated provenance.
- Database corruption, duplicate ingestion, failed writes, and stale record versions.

### Partially mitigated

- A copied browser profile may expose local data and browser-managed key state depending on the platform.
- Encryption at rest helps only while keys remain unavailable to the attacker.
- A same-origin script executing while the vault is unlocked can use the application's decryption capabilities and read plaintext.
- Endpoint malware, administrator compromise, malicious browser builds, and compromised signed updates are outside the browser app's ability to fully prevent.

### Explicitly out of scope

- Hiding plaintext context from an AI provider after the user authorizes sending it there.
- Erasing plaintext or keys previously copied by a revoked device.
- Hiding all traffic analysis, ciphertext size, sync timing, account relationships, or device metadata.

## 3. Trust boundaries

### Trusted client

The browser or future desktop companion is responsible for:

- vault unlock and key lifecycle;
- source-event normalization and deduplication;
- memory extraction, validation, consolidation, and indexing;
- local retrieval and permission filtering;
- decryption, context assembly, and explicit provider delivery;
- encryption before durable persistence or synchronization.

The client is trusted while unlocked but is not immune to XSS, malicious dependencies, compromised updates, or endpoint compromise.

### Local storage

IndexedDB stores encrypted envelopes and purpose-separated opaque tokens. It is a transactional persistence mechanism, not a confidentiality boundary. Treat all values read from it as untrusted and validate them before use.

Do not use LocalStorage or SessionStorage for memory content, plaintext keys, recovery material, or session secrets.

### Managed cloud vault

The cloud service stores ciphertext envelopes, encrypted recovery envelopes, account/device coordination metadata, monotonic sync cursors, and only the minimum metadata required for sync and abuse prevention. It must never receive plaintext memory, source transcripts, embeddings, the Vault Key Bundle, DEKs, or recovery secrets in encrypted-vault mode.

### AI providers

An AI provider receives plaintext context deliberately supplied by an authorized integration. Vault encryption does not extend through the provider's inference boundary. Identify what is shared, with which provider, and under which permission policy.

## 4. Selected cryptographic direction

The selected direction is documented normatively in [ADR-0007](../decisions/ADR-0007-LOCAL-VAULT-KEY-HIERARCHY.md). The main choices are:

- Independent random 256-bit vault index and epoch keys.
- HKDF-SHA-256 for domain-separated purpose-specific subkeys.
- HMAC-SHA-256 for opaque memory and source-event lookup tokens.
- A fresh random 256-bit DEK for each immutable memory version.
- AES-256-GCM for memory payload encryption and DEK wrapping, with fresh 96-bit nonces and 128-bit authentication tags.
- A per-envelope wrapping key derived from the current epoch key using a fresh random 256-bit HKDF salt.
- A separate random 256-bit recovery secret, encoded as a checksummed 24-word mnemonic, used to derive a recovery wrapping key with HKDF-SHA-256.
- No key derivation from the NEURON account password.

Use separate AAD domains. Content AAD binds the content format/suite, vault ID, opaque record token, record version, payload schema version, and memory-content purpose; it deliberately excludes key epoch so the payload ciphertext remains valid when only the DEK wrapper is rotated. DEK-wrap AAD binds the wrapping format/suite, vault ID, record token, record version, key epoch, and record-key-wrap purpose. Recovery-envelope AAD binds the recovery format, vault ID, epoch, and recovery purpose. All AAD uses a fixed, versioned, unambiguous binary encoding.

The precise binary framing, field validation, test vectors, browser compatibility matrix, and dependency review must be completed before implementation. No custom cryptographic primitives are permitted.

## 5. Key and recovery lifecycle

### Create

1. Generate a random vault ID, index key, epoch key, and recovery secret on the trusted client.
2. Derive only purpose-specific subkeys with explicit versioned HKDF labels.
3. Create the recovery envelope locally and verify it can be opened before setup completes.
4. Show the recovery mnemonic once, require a confirmation step, and explain the irreversible loss scenario.
5. Do not persist plaintext key material or recovery data.

### Unlock and lock

The first browser MVP requires the recovery secret to unlock a new browser session. Keep key material in memory only. A lock operation should drop key references and plaintext caches as far as practical; it cannot promise complete zeroization in a garbage-collected JavaScript runtime.

### Recover

The recovery secret unlocks the Vault Key Bundle; it does not reconstruct lost ciphertext. In the first local-only browser milestone, the recovery envelope and encrypted memory records are stored in IndexedDB. If the browser profile is cleared or lost, recovery requires a separately exported encrypted vault backup containing both the ciphertext records and recovery envelope. Backup export/import is not implemented yet and must be completed before NEURON advertises clean-device restore. Future cloud sync may provide a ciphertext backup source, but it is deferred. Account password reset is not vault recovery.

### Rotate and revoke

A normal epoch rotation creates a new epoch key and re-wraps the record DEKs. The record ciphertext need not be re-encrypted. Keep the index key stable so lookup tokens survive ordinary rotations. An index-key rotation is a separate full migration.

If the recovery secret and its recovery envelope are compromised, treat the complete Vault Key Bundle as compromised. Reissuing the recovery envelope alone does not revoke copies of the old secret/envelope. A full recovery requires fresh index and epoch keys, new recovery material, re-indexing event and memory tokens, fresh DEKs and re-encryption of retained records, and a reviewed device-revocation process. Previously copied plaintext, keys, ciphertext, and backups cannot be made secret again.

Device revocation and cloud synchronization are not part of the first browser MVP. The service must reject revoked devices and old-epoch writes once multi-device sync is introduced. A device may retain anything it previously downloaded.

## 6. Device enrollment and cloud sync

Start with one browser profile and a local vault. Recovery-based restore is the only initial clean-device path.

Before multi-device sync, specify an explicit device-approval ceremony and independently review the protocol. HPKE (RFC 9180) in sender-authenticated mode is the candidate for transferring current epoch key material to a verified recipient device. The exact library, key identities, QR/confirmation ceremony, and revocation protocol are not selected here.

A server-side cursor is not enough to prove a client has not been rolled back. Define trusted monotonic checkpoints, tombstone retention, backup restoration, offline-device behavior, and deletion propagation before cloud sync can carry production user memory.

## 7. Metadata exposure

The cloud may observe:

- account/device identifiers and their relationships;
- opaque memory and event tokens;
- key epoch and envelope/schema versions;
- ciphertext and envelope sizes;
- timestamps, sync ordering, and request timing.

Stable lookup tokens intentionally leak equality/frequency patterns. Record type, project names, relationships, tags, source text, evidence, and sensitive timestamps should remain encrypted where practical. Do not claim complete metadata privacy.

## 8. Browser and supply-chain controls

Before production use:

- serve the authenticated app over a secure context;
- use a restrictive Content Security Policy and avoid runtime CDN scripts;
- evaluate Trusted Types and remove unsafe DOM sinks;
- render imported memories as untrusted text/data;
- keep dependencies minimal and lockfile-pinned;
- review dependency install/build scripts;
- separate public marketing scripts from the trusted app origin where feasible;
- avoid plaintext in logs, analytics, error reports, test snapshots, and crash telemetry;
- minimize plaintext lifetime and the number of modules that can access unlocked keys.

A non-extractable Web Crypto key is not a defense against hostile same-origin code that can invoke it. Do not describe browser key storage as hardware-backed unless that property is actually provided and verified by the platform.

## 9. Required tests and release gates

Before any production user data is stored:

- independent review of protocol, key hierarchy, encoding, nonce lifecycle, recovery, and revocation;
- fixed test vectors for HKDF labels, token derivation, content encryption, DEK wrapping, and recovery;
- authentication failures for wrong key, vault ID, token, record version, epoch, AAD, or cipher suite;
- modified, truncated, malformed, or unknown-version envelopes fail closed;
- retries and concurrent writes never reuse a DEK or nonce;
- recovery works on a clean profile and fails with incorrect material;
- lookup tokens remain stable across normal epoch changes;
- explicit tests for index-key migration, backup restore, tombstones, rollback, and stale devices;
- browser XSS, CSP, dependency, build/update, logging, and crash-report review.

Do not mark production encryption, recovery, cloud sync, or E2EE as implemented until code, tests, operational behavior, and independent review are complete.
