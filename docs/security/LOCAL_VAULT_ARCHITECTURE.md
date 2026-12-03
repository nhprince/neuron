# NEURON Local Vault — Security and Cryptographic Design Proposal

- **Status:** Draft for product-owner and security review
- **Date:** 2026-12-03
- **Decision status:** No cryptographic protocol is approved by this document
- **Scope:** Browser-first local vault, future desktop companion, encrypted synchronization

> This document is a design proposal, not an implementation claim or security certification. No cryptographic code should be shipped from this draft without protocol selection, implementation review, and tests.

## 1. Why this design is required

NEURON's memory-management domain now defines versioned edits, approval, confirmation, archival, restoration, tombstone deletion, and an atomic compare-and-swap repository port. A durable adapter is the next dependency.

The adapter must not persist plaintext personal memory merely to make the UI work. The intended product model is that trusted user-controlled components process plaintext, while a managed cloud vault receives ciphertext and only the metadata strictly required for synchronization.

The security design must cover local storage, unlocked runtime memory, device enrollment, multi-device key sharing, recovery, revocation, key rotation, backups, and deletion. These are one connected system; selecting only an encryption algorithm is not enough.

## 2. Security goals

1. Memory content is encrypted before it is written to durable local storage or sent to a managed cloud service.
2. The cloud service cannot decrypt memory records or device key envelopes.
3. A user can use one vault across multiple explicitly enrolled devices.
4. A new device can only receive vault access after an authenticated and visible enrollment flow.
5. Recovery is possible only through a user-controlled recovery mechanism, not a service-side password reset.
6. Revocation prevents a removed device from receiving future keys and data. The design must explain that revocation cannot erase plaintext or keys already copied by that device.
7. Updates are versioned and conflict-safe; deletions create authenticated tombstones that survive synchronization.
8. Memory provenance, lifecycle, source evidence, and access policies remain inside encrypted payloads wherever practical.
9. The client validates decrypted data against versioned schemas. Ciphertext and imported content are always treated as untrusted input.
10. Cryptographic choices are made from maintained, reviewed implementations rather than custom primitives.

## 3. Threat model

### In-scope threats

- A cloud database or object-storage operator attempts to read stored memory.
- A cloud account, database snapshot, backup, or object store is disclosed.
- A network attacker observes or modifies synchronization traffic.
- A device is lost, stolen, or decommissioned.
- An enrolled device is revoked and must not receive future vault keys.
- Stored ciphertext, headers, version numbers, or metadata are modified, replayed, truncated, or rolled back.
- A malicious or compromised integration attempts to read more memory than authorized.
- A memory record or imported transcript contains prompt-injection content or forged claims.
- A stale client attempts to overwrite a newer memory version or restore a previously deleted record.

### Partially mitigated threats

- Someone obtains a copy of the browser profile or local database while the vault is locked. Local encryption can make this materially harder to exploit, but browser-profile and platform security remain part of the trust boundary.
- A same-origin script vulnerability occurs while the vault is unlocked. Encryption at rest does not prevent hostile JavaScript executing in the trusted origin from invoking decryption operations or reading plaintext in memory.
- A local malware process or administrator controls the operating system. A browser-based application cannot promise protection against a fully compromised endpoint.

### Out of scope for the first browser MVP

- Protection against a malicious browser binary, compromised operating system, hardware implant, or malicious browser extension with equivalent origin privileges.
- Preventing an AI provider from processing plaintext context that the user deliberately sends to it.
- Hiding all traffic analysis. Sync timing, ciphertext size, coarse device metadata, and account relationships may remain visible unless additional measures are designed and evaluated.

## 4. Trust boundaries and data flow

### Trusted client

The browser application or future desktop companion is responsible for:

- Unlocking the vault.
- Decrypting and validating local memory.
- Running memory extraction and consolidation.
- Running local search and context ranking.
- Enforcing user and integration permissions.
- Encrypting records before durable persistence or synchronization.
- Creating key envelopes for newly enrolled devices.
- Recording which context was intentionally shared with an AI provider.

The trusted client is not automatically safe from XSS, malicious dependencies, compromised updates, or endpoint compromise. Reduce script privileges, keep dependencies reviewable, and minimize the amount and duration of plaintext held in memory.

### Local storage

IndexedDB is the initial browser persistence candidate because it is a transactional client-side database. It is not a confidentiality boundary. OWASP explicitly warns that browser-profile access can expose or modify its contents and that XSS can read or write IndexedDB. LocalStorage must not be used for memory content, vault keys, recovery material, or session secrets.

Persist ciphertext and the minimum metadata required to locate and synchronize records. Treat every value read from local storage as untrusted input and validate it before use.

### Managed cloud vault

The managed service may store:

- Opaque account and device identifiers.
- Encrypted record envelopes.
- Encrypted source archives and attachments.
- Device public keys and encrypted vault-key envelopes.
- Monotonic sync cursors, idempotency metadata, and tombstones.
- Minimal operational state required for rate limits, abuse prevention, and synchronization.

It must not receive plaintext memory, plaintext source transcripts, unwrapped vault keys, recovery secrets, or decrypted embeddings in the E2EE mode.

### AI providers

An AI provider receives plaintext context intentionally supplied by the user or an authorized integration. Vault encryption does not extend through the provider's inference boundary. The UI must identify what is shared, with which provider, and under which permission policy.

## 5. Candidate cryptographic architecture

The following is a candidate to evaluate, not an accepted suite.

### 5.1 Vault root key

- Generate a high-entropy random vault root key on a trusted client.
- Keep it separate from the account password and authentication session.
- Assign an explicit key epoch so device revocation and vault rotation can be represented.
- Never upload the plaintext root key to the service.
- Use a vetted key-derivation function with domain separation to derive purpose-specific subkeys where the selected protocol supports that approach.
- Do not reuse a key across unrelated purposes such as memory payload encryption, local index protection, and device-envelope encryption.

A formal key hierarchy, key derivation labels, epoch semantics, and cryptoperiod limits must be specified before implementation.

### 5.2 Memory record encryption

Evaluate an authenticated-encryption construction such as AES-256-GCM or XChaCha20-Poly1305 through a maintained library and protocol design.

Each encrypted record envelope should be versioned and should carry the minimum required fields, for example:

- Envelope schema version.
- Cipher-suite identifier.
- Key epoch.
- Opaque record identifier.
- Record version.
- Nonce or algorithm-specific nonce state.
- Ciphertext and authentication tag.
- Associated-data format version.

Associated data should authenticate the fields that must remain bound to the ciphertext, such as the opaque record ID, version, key epoch, and envelope version.

**Nonce management is a release blocker.** For AES-GCM, an IV must not be reused with the same key. NIST SP 800-38D specifies an IV uniqueness requirement and discusses invocation limits. The design must choose and test a nonce strategy, not simply call a random-number function without a documented per-key usage policy.

Versioned edits and retries must not accidentally encrypt distinct plaintexts under a repeated key/nonce pair. Rollbacks, stale devices, failed writes, and re-encryption during key rotation must be included in the analysis.

### 5.3 Device key envelopes

Evaluate HPKE as a standard hybrid public-key encryption construction for delivering a vault-key envelope to an enrolled device. RFC 9180 defines base and authenticated modes and algorithm identifiers including X25519, HKDF-SHA256, and AES-GCM.

The application still needs an authenticated device-enrollment protocol. HPKE base mode alone does not prove that a sender is an authorized device. Enrollment must bind a verified device public key to a user-approved session and an existing trusted device or recovery ceremony.

Compare the HPKE option with a maintained libsodium-based envelope approach. Do not hand-roll X25519, HKDF, AEAD, or custom key wrapping.

### 5.4 Local key custody

For browser builds, Web Crypto can create keys marked non-extractable. This prevents ordinary Web Crypto export operations, but it is not a guarantee against hostile same-origin code using an unlocked key. OWASP's browser storage guidance explicitly warns about this limitation.

Possible custody layers to evaluate:

- Non-extractable Web Crypto keys held by the browser runtime.
- Persisted CryptoKey handles where browser support and lifecycle behavior are verified.
- Platform secure storage in a future Tauri desktop companion.
- A user-controlled recovery secret that wraps a recoverable vault key.

Do not describe browser storage as hardware-backed unless the platform actually provides and verifies that property.

### 5.5 Recovery

Compare two user-controlled recovery options:

**Option A — Random recovery key**
- Generate a high-entropy random recovery secret.
- Show it once in a recovery ceremony.
- Allow the user to save/print it through a clearly explained flow.
- Use it to unwrap a recovery envelope for the vault key.
- Loss of every enrolled device and the recovery key means the vault is unrecoverable.

**Option B — User passphrase**
- Derive a wrapping key using a vetted password KDF with per-user random salt and explicit cost parameters.
- Evaluate Argon2id through a maintained implementation and platform support; do not invent a password KDF.
- Clearly explain that a weak passphrase reduces the protection of the recovery envelope.
- Rate limiting and offline guessing resistance must be analyzed separately from account login controls.

No recovery secret or plaintext vault key may be sent to the authentication provider. Password reset must not silently imply memory-key recovery.

### 5.6 Key rotation and device revocation

Define:

1. A monotonically increasing key epoch.
2. How an existing trusted device approves a new device.
3. How a new epoch is generated after device revocation.
4. How active records and backups are re-encrypted or rewrapped.
5. How offline devices detect that their old epoch is revoked.
6. How stale sync events and old backups are prevented from resurrecting deleted or revoked state.

A revoked device may retain ciphertext and plaintext it already downloaded. Rotation can protect future data, but cannot retroactively erase what the device owner copied.

## 6. Local repository contract

The durable local adapter must implement the existing memory-domain contracts:

- Ingestion store: list memories, idempotency lookup, and atomic commit of memory records plus processed source-event keys.
- Management repository: get/list and atomic compare-and-swap memory updates using the expected version.
- Tombstone support: deletion transitions must be durable and synchronized, not physical deletion that loses the ability to suppress stale replicas.
- Transaction guarantees: a memory edit and its version increment must be atomic.
- Schema validation: parse decrypted records using the versioned Zod contracts before returning them to the memory engine or UI.

The repository API should accept and return validated domain records. Encryption and serialization belong in a lower adapter layer so memory-core stays platform-neutral.

## 7. XSS, supply-chain, and runtime controls

Because the trusted browser origin handles plaintext after unlock:

- Remove runtime CDN scripts from the production application.
- Use a restrictive Content Security Policy.
- Evaluate Trusted Types for DOM sinks.
- Avoid unsafe HTML rendering of memory or imported content.
- Keep dependencies minimal and pinned through the lockfile.
- Review build scripts and third-party packages.
- Do not load remote scripts into the authenticated app.
- Separate marketing-site scripts from the authenticated app origin where feasible.
- Minimize plaintext lifetime and avoid logging memory content or decrypted context.
- Keep source imports, stored memories, and context packets untrusted; validate schemas and encode output.

These controls reduce exposure but do not make an active XSS vulnerability harmless.

## 8. Required lifecycle flows

The implementation must specify and test:

1. Create vault and generate initial key material.
2. Unlock vault on an enrolled device.
3. Lock vault and clear in-memory plaintext/key references where practical.
4. Enroll a second device with explicit user approval.
5. Restore from recovery material on a clean device.
6. Revoke a lost device and rotate the key epoch.
7. Sync updates and resolve optimistic concurrency conflicts.
8. Tombstone deletion and suppression of stale replicas.
9. Export decrypted user data through an explicit user action.
10. Delete the vault and document cloud backup expiry and the limits of local deletion.

## 9. Required tests and release gates

Before any production persistence adapter is called secure:

- Modified ciphertext fails authentication and produces no plaintext.
- Wrong key, wrong epoch, wrong record ID, wrong version, and wrong associated data fail closed.
- Nonce/key reuse is prevented by design and covered by tests.
- Duplicate source events remain idempotent across restart and concurrent ingestion.
- Compare-and-swap rejects stale memory versions.
- A deleted record cannot be resurrected by an older replica.
- A revoked device cannot obtain future key envelopes.
- Recovery works on a clean device and fails with incorrect recovery material.
- Rotation handles online and offline devices without silently restoring old access.
- Local database corruption and partial writes fail safely.
- No tests, logs, telemetry, crash reports, or fixtures contain real memory plaintext or keys.
- XSS, dependency, CSP, and update-channel review is completed.
- A qualified security practitioner reviews the protocol before public E2EE claims.

## 10. Decisions still required

- Select the record AEAD and its nonce-management strategy.
- Select the HPKE or alternative device-envelope library and authenticated enrollment mode.
- Finalize vault key hierarchy, derivation labels, and key epoch semantics.
- Choose recovery option and assess usability/loss consequences.
- Define browser key custody limits and desktop companion behavior.
- Define encrypted local backup and restore behavior.
- Define metadata visibility and retention.
- Obtain independent cryptographic review before implementation is considered production-ready.

Until these items are resolved, describe NEURON as **designed toward user-controlled encrypted memory**, not as an implemented end-to-end encrypted vault.

## References

- OWASP, [HTML5 Security Cheat Sheet — Storage APIs](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)
- OWASP, [Cryptographic Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)
- IETF, [RFC 9180 — Hybrid Public Key Encryption](https://www.rfc-editor.org/rfc/rfc9180.html)
- NIST, [SP 800-38D — Galois/Counter Mode (GCM) and GMAC](https://csrc.nist.gov/pubs/sp/800/38/d/final)
- MDN, [SubtleCrypto.generateKey()](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/generateKey)
- MDN, [SubtleCrypto.deriveKey()](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey)
