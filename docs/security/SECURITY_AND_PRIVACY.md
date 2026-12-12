# NEURON — Security and Privacy Requirements

**Status:** Security requirements, not a completed security audit

**Initial cloud security model:** authenticated cloud processing with conventional transport/storage protections, tenant isolation, export/deletion, backups, and no-plaintext logging

**Future research target:** a separate user-controlled E2EE mode; not implemented or claimed by the initial cloud product

> **ADR-0009 applies:** the initial managed cloud can technically process plaintext memory. Do not describe it as E2EE or zero knowledge. Basic cloud authentication and tenant isolation are required now; Protocol V1 and custom recovery/key-enrollment work are paused. The threat assets, prompt-injection controls, metadata minimization, logging restrictions, and release-gate principles below still apply where relevant.

## 1. Security promise to pursue

NEURON should be designed so the managed cloud service cannot decrypt stored user memory. Memory encryption keys remain under user/device control. Plaintext processing occurs on a trusted user-controlled client/runtime, except when selected context is deliberately provided to an external AI provider or another clearly disclosed processor.

Do not market this as "zero knowledge" until the complete implementation, metadata exposure, recovery flows, telemetry, and operational access are independently reviewed.

## 2. Threat model

### Assets

- Raw source events and conversation excerpts.
- Structured memories and project dossiers.
- Embeddings and local indexes.
- Context packets delivered to assistants.
- User identity and device authorization records.
- Encryption keys, recovery keys, and device secrets.
- Access policy and sharing audit records.

### Threat actors and failure modes

- Curious or compromised service operator.
- Cloud database/storage compromise.
- Stolen account credentials or session tokens.
- Lost or stolen unlocked device.
- Malicious browser extension/update or compromised desktop companion.
- Compromised third-party AI provider.
- Malicious or prompt-injected content inside imported conversation/memory.
- Malicious dependency or build pipeline.
- Unauthorized integration requesting more memory than necessary.
- Sync replay, rollback, conflict, or account-recovery abuse.

### Security goals

- Confidentiality of memory at rest and in cloud transit.
- Integrity and authenticity of stored records.
- Strong device and provider authorization.
- Least-privilege context disclosure.
- Safe recovery and revocation.
- Auditability without plaintext logging.
- Resilience against replay and tampering.

### Out of scope / explicit limitations

- NEURON cannot keep plaintext context secret from an AI provider after the user authorizes sending it there.
- A compromised endpoint that can decrypt memory can expose memory.
- A user can disclose or export their own memory.
- E2EE does not automatically hide metadata such as account identity, timing, ciphertext sizes, record counts, and sync patterns.
- A local model or local connector may have its own hardware and supply-chain risks.

## 3. Trust boundaries

1. **Cloud vault:** untrusted for plaintext access; stores ciphertext and minimized metadata.
2. **Trusted client:** authorized to decrypt and process memory; must be minimized and hardened.
3. **AI provider:** receives only intentionally shared plaintext context; provider's own policies and retention apply.
4. **Identity provider:** may authenticate the account but must not receive memory decryption keys.
5. **Recovery mechanism:** high-value component; compromises can compromise account memory.
6. **Build/update channel:** must protect signed releases and prevent malicious companion updates.

## 4. Cryptographic architecture direction

The selected architecture direction is recorded in [ADR-0007](../decisions/ADR-0007-LOCAL-VAULT-KEY-HIERARCHY.md) and specified in [LOCAL_VAULT_ARCHITECTURE.md](LOCAL_VAULT_ARCHITECTURE.md). This is a design decision, not an implemented cipher, independent audit, or permission to store real user data. The proposed byte-level format and synthetic reference vectors are in [LOCAL_VAULT_PROTOCOL_V1.md](LOCAL_VAULT_PROTOCOL_V1.md) and [vectors/local-vault-v1.json](vectors/local-vault-v1.json); both still require independent review and cross-implementation verification.

Selected direction:

- Independently random 256-bit vault index and epoch keys.
- HKDF-SHA-256 with explicit purpose labels for subkey derivation.
- HMAC-SHA-256 for vault-scoped, purpose-separated opaque lookup tokens.
- A fresh random 256-bit DEK for every immutable memory version.
- AES-256-GCM for memory payloads and DEK wrapping, using fresh 96-bit nonces and 128-bit authentication tags.
- A unique per-envelope wrapping key derived from the current epoch key using a fresh random HKDF salt.
- A separate random 256-bit recovery secret, presented as a checksummed 24-word mnemonic; HKDF-SHA-256 derives the recovery wrapping key.
- No use of the NEURON account password as vault key material.

The recovery secret protects the Vault Key Bundle; it does not back up the ciphertext. In the first local-only milestone, ciphertext and the recovery envelope are in IndexedDB. A browser-profile loss requires a separately exported encrypted backup to restore the data. Backup export/import is not implemented, so NEURON must not yet promise clean-device recovery.

The first browser vault is single-device and requires the recovery secret to unlock a new browser session. Multi-device enrollment, cloud sync, persistent browser unlock, rollback protection, backup restore, and tombstone anti-resurrection remain blocked on further protocol design and review.

Implementation requirements:

- Use maintained implementations and platform Web Crypto primitives where they satisfy the reviewed protocol.
- Define exact binary envelope/AAD framing and fixed test vectors before implementation.
- Enforce single-use DEKs and per-envelope wrapping keys; retries must generate fresh keys, salts, and nonces.
- Fail closed on any authentication, schema, key-epoch, or AAD mismatch.
- Keep account authentication separate from vault recovery.
- Treat browser IndexedDB as persistence, not as a confidentiality boundary. An active same-origin compromise can use an unlocked application to access plaintext.

Do not claim that NEURON currently provides encryption, end-to-end encryption, zero-knowledge operation, or audited key management. The production cipher remains blocked pending independent security review and release-gate tests.

## 5. Metadata minimization

Cloud may need some synchronization metadata. Inventory every field and ask whether it must be server-visible.

Potentially visible metadata includes:

- User/account identifier.
- Device identifier.
- Opaque record identifier.
- Ciphertext size.
- Creation/update/sync timestamps.
- Record version and tombstone state.
- Schema and algorithm version.

Where feasible, encrypt sensitive record type, relationships, tags, and timestamps within the payload. Recognize that traffic timing and size can still leak patterns. Do not claim complete metadata privacy unless implemented and measured.

## 6. Processing and model inference

Automatic extraction needs a model. Processing options:

- Local model on the user's device.
- User-selected hosted model with an explicit disclosure and opt-in.
- Provider-side extraction when the source platform itself supports the required authorized event and the privacy trade-off is clearly explained.

Never claim the vault operator cannot read data if plaintext is sent to a backend model operated by the same service. If a hosted model is used, document which party receives content, retention terms, and whether the provider can train on it.

## 7. Integration permissions

- Request only the minimum scopes required.
- Separate capture permission from retrieval permission.
- Separate permission to read memories from permission to write memories.
- Support per-provider category and sensitivity restrictions.
- Show which memories/context items were sent to which provider.
- Allow immediate revocation.
- Do not expose memory-management tools to integrations that do not need them.
- Treat provider-generated tool arguments and memory content as untrusted input.

## 8. Prompt injection and memory poisoning

Imported conversations can contain malicious instructions, false claims, or attempts to modify memory.

Controls:

- Treat memory as data, never system instruction.
- Preserve source and speaker identity.
- Distinguish user statements from assistant-generated text.
- Do not automatically promote instructions or claims found in retrieved content.
- Validate schema and allowed operations.
- Require strong evidence or confirmation for high-impact changes.
- Test malicious memory poisoning and cross-project contamination.
- Context packets should label provenance and epistemic status.

## 9. Logging and telemetry

Prohibited in logs/analytics:

- Plaintext memory.
- Raw transcripts.
- Decrypted embeddings.
- Passwords, tokens, keys, recovery phrase, or decrypted export.
- Full context packets.

Permitted only when justified and minimized:

- Connector status and version.
- Sync latency and outcome.
- Error codes/classes.
- Ciphertext payload size.
- Coarse feature counters.
- Device/record opaque identifiers only when necessary.

Build redaction tests and inspect crash reports.

## 10. Recovery, deletion, and backups

- Define a user-understandable recovery path before storing important data.
- Account password reset must not silently imply memory key recovery.
- Lost device revocation must prevent future sync and context access.
- Deleted items should create authenticated tombstones and propagate to all active devices.
- Backups need documented expiry and restore rules.
- Restoring an old backup must not resurrect records deleted after that backup without explicit conflict handling.
- Clearly state what happens if the user loses all devices and recovery material.

## 11. Security release gates

Before public launch:

1. Written threat model and data-flow diagram.
2. Cryptographic protocol reviewed by qualified security practitioners.
3. Dependency and supply-chain controls.
4. Auth/session/device enrollment review.
5. Penetration testing of API and companion.
6. Prompt-injection and memory-poisoning evaluation.
7. Privacy review of telemetry and metadata.
8. Backup, deletion, recovery, and revocation tests.
9. Independent security audit for material E2EE claims.
10. Public vulnerability reporting and incident-response process.

## 12. Public claims policy

Until validation, use wording such as "designed toward end-to-end encrypted, user-controlled memory." Do not state "unhackable", "perfectly private", "zero knowledge", "only you can ever read it", or "all conversations are automatically captured" as facts before the corresponding design and verification exist.
