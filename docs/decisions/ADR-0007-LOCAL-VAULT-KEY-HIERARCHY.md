# ADR-0007: Local Vault Key Hierarchy and Recovery

- **Status:** Accepted architecture direction; Protocol V1 is drafted for independent review; implementation remains blocked
- **Date:** 2026-12-03
- **Scope:** Browser-first local vault, future desktop companion, optional encrypted synchronization

**Protocol specification:** [LOCAL_VAULT_PROTOCOL_V1.md](../security/LOCAL_VAULT_PROTOCOL_V1.md)  
**Reference vectors:** [local-vault-v1.json](../security/vectors/local-vault-v1.json)

## Context

NEURON already has a crypto-agnostic VaultCipher boundary and an IndexedDB adapter that persists opaque ciphertext envelopes. It does not yet have production encryption, key recovery, device enrollment, or cloud synchronization.

The architecture must preserve a strict separation between memory content encryption, deterministic lookup/idempotency tokens, recovery, device authorization, and account authentication. Using one long-lived key for all purposes would couple token stability to key rotation and increase the consequences of key misuse. A user-chosen account password is not an acceptable substitute for randomly generated memory-encryption key material.

## Decision

Adopt a **local-first, envelope-encrypted vault** with a separately managed lookup key, an epoch encryption key, one-time record data keys, and a user-held random recovery secret.

### 1. Vault identity and key bundle

Each vault has a random, non-secret 128-bit vault ID and a secret **Vault Key Bundle (VKB)**:

| Secret        |     Size | Purpose                                           | Rotation                                                                                 |
| ------------- | -------: | ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| vaultIndexKey | 256 bits | Derives memory and source-event lookup-token keys | Stable across ordinary device-revocation epochs; rotate only with a full token migration |
| vaultEpochKey | 256 bits | Derives per-envelope key-wrapping keys            | New random key for every key epoch                                                       |

Generate both keys independently with a cryptographically secure random number generator on the trusted client. Never derive one from the other. Neither key is uploaded in plaintext.

Use HKDF-SHA-256 with explicit, versioned purpose labels and vault/epoch context to derive subordinate keys. Do not reuse derived keys across encryption, lookup-token, recovery, or device-envelope purposes.

### 2. Memory record encryption

For every immutable memory-record version:

1. Generate a fresh random 256-bit Data Encryption Key (DEK).
2. Serialize the validated memory payload using a versioned format.
3. Encrypt that payload with AES-256-GCM, a fresh 96-bit nonce, and a 128-bit authentication tag.
4. Derive a one-envelope key-wrapping key from vaultEpochKey using HKDF-SHA-256 with a fresh random 256-bit salt and a domain-separated label.
5. Encrypt the DEK with AES-256-GCM under that derived wrapping key, using a separate fresh 96-bit nonce and a 128-bit tag.
6. Persist the wrapped DEK, both salts/nonces, ciphertext, and public envelope metadata as one opaque versioned envelope.

Each DEK and each derived wrapping key are single-use. A failed write or retry must create new key material and new nonces; never retry encryption by reusing a prior key/nonce pair. A new record version always gets a new DEK.

Use separate AAD domains with a fixed, versioned, unambiguous binary encoding:

- **Content AAD** binds the content protocol/format version, content cipher-suite identifier, vault ID, opaque memory lookup token, record version, payload schema version, and the memory-content purpose. It deliberately excludes the key epoch and DEK-wrapping metadata. This allows the DEK wrapper to move to a new epoch without changing the payload ciphertext.
- **DEK-wrap AAD** binds the wrapping protocol/format version, wrapping cipher-suite identifier, vault ID, opaque memory lookup token, record version, key epoch, and the record-key-wrap purpose. The epoch is authenticated here.
- **Recovery-envelope AAD** binds the recovery-envelope version, vault ID, key epoch, and recovery-envelope purpose.

Do not concatenate variable-length strings without explicit lengths or use ordinary JSON serialization as an implicit canonical format. Publish exact binary framing and fixed test vectors before implementation. Decryption must fail closed on any mismatch or authentication error and must not return partial plaintext.

**Why this construction:** AES-GCM provides authenticated encryption. A fresh, one-use DEK per immutable version avoids coordinating a global content nonce counter across browser tabs and devices. A per-envelope derived wrapping key avoids reusing a GCM key for multiple key-wrap operations. The extra metadata and two authenticated-encryption operations are an intentional simplicity/security trade-off for the first implementation.

### 3. Lookup and idempotency tokens

Derive two independent keys from vaultIndexKey using HKDF-SHA-256:

- memory-lookup-v1;
- source-event-lookup-v1.

Generate opaque lookup/idempotency tokens with HMAC-SHA-256 over the canonical identifier bytes. Use vault-scoped, purpose-separated inputs and a fixed encoding.

These tokens are visible to local IndexedDB and may be visible to the sync service. They reveal equality and frequency patterns, but should not disclose the original identifiers without the index key. Keep the index key stable across ordinary encryption-key epochs so existing IndexedDB primary keys and processed-event markers remain reachable.

If the index key itself is compromised, token rotation requires a complete, tested re-index/migration. It is not the same operation as routine device revocation.

### 4. Recovery

Generate a separate, independent 256-bit recovery secret using the trusted client's CSPRNG. Present it as a BIP-39 English 24-word mnemonic representing 256 bits of random entropy plus the 8-bit checksum, using a maintained implementation. Decode the mnemonic to its 32-byte entropy and feed that entropy directly to the reviewed HKDF recovery derivation; do not use BIP-39 mnemonic-to-seed PBKDF2. Never create this secret from user-chosen words or an account password.

Derive a recovery wrapping key with HKDF-SHA-256 using:

- the decoded 256-bit recovery entropy as input key material;
- a fresh random 256-bit salt;
- a purpose label bound to the vault ID and recovery-envelope version.

Encrypt the complete Vault Key Bundle and current key epoch using AES-256-GCM, a fresh 96-bit nonce, a 128-bit tag, and AAD that binds the vault ID and recovery-envelope version. Store only the encrypted recovery envelope and its public parameters. Re-issue the envelope whenever the epoch key changes.

The user sees and confirms the recovery secret during setup, then stores it outside NEURON (for example, in a password manager or offline backup). NEURON, its authentication provider, telemetry, and AI providers must never receive it. Do not log, analytics-capture, or browser-persist the plaintext recovery secret.

The recovery secret unlocks the Vault Key Bundle; it is **not a backup of encrypted memory data**. In the first local-only browser milestone, the recovery envelope and encrypted records live in IndexedDB. Clearing or losing that browser profile destroys those ciphertext copies. Restoring on a clean profile therefore also requires a separately exported encrypted vault backup containing the ciphertext records and recovery envelope. Backup export/import is a separate feature and must be implemented and tested before the product promises clean-device restore. Future cloud sync may provide another ciphertext copy, but it is not part of this milestone.

Account login and vault recovery are separate systems. An account-password reset must never silently restore or reset memory keys. If every ciphertext copy is lost, the memories are lost even if the recovery secret remains. If every enrolled device/ciphertext copy and the recovery secret are lost, the vault is unrecoverable.

If the recovery secret and its recovery envelope are compromised, treat the entire Vault Key Bundle as compromised. Merely issuing a new recovery envelope does not revoke the old secret from copies. Recovery requires a full key migration: new independent index and epoch keys, new recovery secret, token/index rebuild, fresh DEKs and re-encryption of retained records, plus a reviewed device-revocation process. Previously copied plaintext, keys, ciphertext, or backups cannot be made secret again.

A later optional passphrase recovery mode would require a separately reviewed password-based KDF such as Argon2id with explicit parameters. It must not replace the random recovery secret or be implemented by treating a normal account password as key material.

### 5. Browser key custody and first MVP

The first browser vault is local-first and single-device. The key bundle is unlocked into application memory only after the user supplies the recovery secret. A fresh browser session requires unlock again.

Do not persist plaintext key bytes, recovery material, decrypted memory, or exportable key material in LocalStorage, SessionStorage, or IndexedDB. Locking should drop in-memory references and clear plaintext caches as far as the runtime permits; JavaScript cannot promise reliable zeroization of every copied buffer.

IndexedDB stores ciphertext envelopes and opaque tokens only. It is not a security boundary. Non-extractable Web Crypto keys can reduce accidental key export, but same-origin malicious code can still invoke operations with an accessible unlocked key. A compromised unlocked origin can read plaintext. The web application therefore needs a restrictive CSP, no runtime CDN scripts, minimal dependencies, safe rendering, careful update control, and explicit XSS limitations.

Persistent per-device unlock is deferred. The future Tauri companion should use the operating system's credential store where available. Browser-specific conveniences (including WebAuthn PRF or persisted non-extractable CryptoKey handles) require a separate compatibility and threat-model review; they must not be described as hardware-backed by default.

### 6. Epoch rotation and device revocation

The epoch number is monotonic. On an authorized device revocation:

1. Generate a fresh independent vaultEpochKey and increment the epoch.
2. Derive new per-envelope wrapping keys.
3. Re-wrap every retained record DEK under the new epoch key; the record ciphertext itself need not be re-encrypted.
4. Create a new recovery envelope for the updated key bundle.
5. Re-authorize remaining devices only through a reviewed enrollment flow.
6. Reject old-epoch sync writes and stale device credentials at the service boundary.

The separate vaultIndexKey remains stable during ordinary epoch rotation, so lookup tokens remain stable. Rotate it only if it is compromised, with an explicit token migration.

Revocation prevents a device from receiving future keys and sync data. It cannot erase plaintext, keys, ciphertext, or old key envelopes that the device already copied. Offline devices must explicitly re-establish authorization and obtain the current epoch; the server must not silently grant a revoked or stale device access to old key material.

### 7. Device enrollment and synchronization scope

The initial implementation supports one browser profile and recovery-based restore. Do not implement multi-device cloud sync yet.

Before multi-device sync, define and independently review an authenticated enrollment ceremony. The candidate device-envelope protocol is HPKE (RFC 9180), using a maintained implementation and a sender-authenticated mode with a verified sender-device key. Bind the recipient key, sender identity, vault ID, epoch, and approval ceremony. A server login alone is not proof that a device should receive vault keys.

Also define a trusted anti-rollback/checkpoint model for append-only sync, tombstone retention, stale backups, offline devices, and deletion propagation. A server cursor alone is not proof that a client has not been served an older state.

### 8. Metadata and cloud boundary

Under the intended encrypted-sync mode, the service may see account/device identifiers, opaque lookup/event tokens, key epochs, envelope/schema versions, ciphertext sizes, server timestamps, and sync ordering. It must not receive plaintext memories, transcripts, embeddings, the Vault Key Bundle, DEKs, or recovery material.

Record type, project names, relationships, tags, source text, evidence, and sensitive timestamps should remain inside encrypted payloads where practical. Do not claim all metadata is hidden: stable opaque tokens leak equality/access patterns, and traffic timing and ciphertext size may remain observable.

## Consequences

### Benefits

- No dependency on a user-chosen password for the primary vault key.
- Record content and DEK wrapping use authenticated encryption.
- One-time DEKs avoid a global AES-GCM nonce counter for record content.
- Stable lookup tokens survive ordinary epoch changes.
- Device revocation can rotate DEK-wrapping access without re-encrypting every record payload.
- Account authentication remains separate from memory confidentiality.

### Costs and limitations

- Every record version carries key-wrap metadata and requires two authenticated-encryption operations.
- Recovery requires the user to safeguard a high-entropy secret; loss of every device and the secret is permanent.
- Browser sessions require explicit unlock until a separately reviewed device-unlock mechanism exists.
- Stable lookup tokens expose equality and frequency patterns.
- Multi-device sync, anti-rollback, device revocation, and backup restore remain future work.
- XSS or endpoint compromise can expose unlocked plaintext.

## Explicitly deferred

- Production cryptographic implementation and production user-data persistence.
- Selection of a specific HPKE library and complete device enrollment protocol.
- Persistent browser device unlock.
- Passphrase-based recovery.
- Multi-device synchronization and server-side anti-rollback.
- Backup retention and cryptographic-erasure policy.
- Any public claim that NEURON is audited, zero-knowledge, or fully end-to-end encrypted.

## Required release gates

Before connecting a production cipher to user data:

- Independently review the protocol, key hierarchy, encoding, nonce/key lifecycle, recovery, and revocation design.
- Select and review maintained implementation dependencies; prefer Web Crypto primitives where they meet the protocol and test actual target browsers.
- Publish fixed test vectors for key derivation, content encryption, wrapping, AAD, and recovery.
- Test wrong key, wrong vault ID, wrong record ID/token, wrong version/epoch, wrong AAD, modified/truncated ciphertext, malformed metadata, and unknown suite/version.
- Test that each record version and each wrapping operation gets fresh one-use key material and fresh nonces, including failed writes/retries and concurrent tabs.
- Test recovery on a clean browser profile and ensure wrong recovery material fails closed.
- Test stable token behavior across epoch rotations and full token migration after index-key rotation.
- Test corruption, browser restart, backup restore, deletion/tombstones, rollback, and stale-device behavior.
- Complete CSP, XSS, dependency, build/update-channel, logging, and crash-report reviews.
- Obtain an independent security review before storing real user memory or making E2EE/zero-knowledge claims.

## References

- OWASP, [Cryptographic Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)
- OWASP, [Key Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html)
- IETF, [RFC 5869 — HKDF](https://www.rfc-editor.org/rfc/rfc5869.html)
- IETF, [RFC 9180 — HPKE](https://www.rfc-editor.org/rfc/rfc9180.html)
- NIST, [SP 800-38D — GCM and GMAC](https://csrc.nist.gov/pubs/sp/800/38/d/final)
- MDN, [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API)
- MDN, [SubtleCrypto — Storing CryptoKey objects](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto)
