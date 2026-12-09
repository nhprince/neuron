# NEURON Local Vault Protocol V1 — Independent Review Checklist

- **Purpose:** Request an independent cryptographic and application-security review before production implementation.
- **Status:** Prepared for an external reviewer; no independent review has been completed.
- **Protocol draft:** [LOCAL_VAULT_PROTOCOL_V1.md](LOCAL_VAULT_PROTOCOL_V1.md)
- **Architecture decision:** [ADR-0007](../decisions/ADR-0007-LOCAL-VAULT-KEY-HIERARCHY.md)
- **Reference vectors:** [local-vault-v1.json](vectors/local-vault-v1.json)

## Reviewer profile

The reviewer should have practical experience with cryptographic protocol design, key management, authenticated encryption, and browser or cross-platform client security. A general application-code review is not a substitute for protocol review.

## Review scope

### 1. Threat model and boundaries

- Are the cloud, browser runtime, IndexedDB, operating system, AI provider, identity provider, telemetry, and update channel trust boundaries stated accurately?
- Are active same-origin XSS, malicious extensions, dependency compromise, endpoint malware, copied backups, and compromised devices treated honestly?
- Are metadata leaks (stable lookup equality/frequency, record counts, sizes, timing, account/device relationships) sufficiently explicit?
- Are claims limited to the implemented threat model, without implying that E2EE or zero-knowledge behavior already exists?

### 2. Key hierarchy and derivation

- Are vaultIndexKey and vaultEpochKey correctly independent and limited to their distinct purposes?
- Are HKDF-SHA-256 salts, info fields, domain separation, context lengths, version identifiers, and suite identifiers correct and sufficient?
- Are HMAC-SHA-256 lookup tokens scoped to a vault and purpose, and is their stable equality/frequency leakage acceptable?
- Are providerId, integrationId, and provider-local idempotencyKey namespaced without Unicode or serialization ambiguity?
- Are all integer encodings, length limits, UTF-8 rules, and Base64URL canonicalization unambiguous across JavaScript and future native clients?

### 3. AES-GCM construction and envelope formats

- Is the fresh random one-use DEK per immutable memory version the right construction?
- Is the per-envelope HKDF-derived one-use wrapping key sufficient, and are random salts/nonces handled safely under retries, parallel tabs, crashes, and failed writes?
- Are 96-bit nonce use, 128-bit tags, message size limits, and overall GCM usage bounds correct?
- Does every security-sensitive header field have an appropriate authenticated binding in Content AAD, DEK-wrap AAD, or Recovery AAD?
- Are NVM1, NVK1, and NVR1 field offsets, length checks, duplication rules, integer constraints, and fail-closed parsing complete?
- Does epoch rotation preserve content ciphertext safely while re-wrapping DEKs, without allowing stale or cross-vault envelope substitution?

### 4. Canonical serialization and input validation

- Does the proposed JCS/RFC 8785 serialization cover every field type in MemoryItem?
- Are unsupported numbers, duplicate JSON keys, lone surrogates, malformed UTF-8, unknown schema versions, and oversized records rejected?
- Are memory identity, schema version, lifecycle state, provenance, record version, and envelope metadata consistently authenticated and checked?

### 5. Recovery and incident response

- Is BIP-39 English 24-word encoding a suitable representation for 256 bits of uniformly random recovery entropy?
- Is feeding the decoded entropy directly into the specified HKDF, rather than using the BIP-39 mnemonic-to-seed PBKDF2 function, correct and clearly explained?
- Are setup confirmation, offline storage guidance, accidental disclosure, clipboard/screenshots, telemetry, and recovery input handling adequately addressed?
- Does the design correctly distinguish recovery of the Vault Key Bundle from backup of encrypted records?
- Is the full-migration response to recovery-secret or index-key compromise complete, and are the limitations of previously copied plaintext/ciphertext stated?
- Are account password reset and vault recovery sufficiently separated?

### 6. Browser and multi-device lifecycle

- Are in-memory key custody, lock behavior, JavaScript garbage collection, non-extractable CryptoKey limitations, CSP, Trusted Types, dependency/update controls, and origin isolation sufficiently addressed?
- Is single-device-only the right first release boundary?
- Are authenticated enrollment, HPKE sender/recipient authentication, revocation, offline devices, anti-rollback checkpoints, tombstones, backup restore, and stale key epochs correctly deferred?
- What should change before any multi-device or cloud-sync implementation begins?

### 7. Verification evidence

Review the machine-readable vectors and the test code. Reproduce the results independently rather than trusting the committed outputs.

Evidence currently available, all reproduced from the specification rather than from each other:

- `packages/local-vault/src/protocol-v1-vectors.test.ts` — Node Web Crypto, 5 tests.
- `scripts/verify-local-vault-v1-browsers.mjs` — Playwright-pinned Chromium, Firefox and WebKit, 11 checks in each engine.
- `scripts/protocol-v1-reference-python/verify_protocol_v1.py` — an independent third implementation. HKDF and HMAC hand-rolled from RFC 5869/4231, AES-256-GCM via pycryptodome, RFC 8785 JCS implemented locally. 38 checks, including packed NVM1 and NVR1 bytes and the fail-closed cases. Runs in CI.

A self-audit against this checklist exists at [PROTOCOL_V1_SELF_AUDIT_2026-12-09.md](PROTOCOL_V1_SELF_AUDIT_2026-12-09.md). It is explicitly **not** an independent review and does not satisfy the release gate; read it as preparation, and re-derive its findings rather than trusting them.

- RFC 5869 HKDF-SHA-256 test case 1.
- RFC 4231 HMAC-SHA-256 test case 1.
- NIST SP 800-38D AES-256-GCM test case 14.
- Integrated lookup-token derivation, JCS bytes, content encryption, DEK wrapping, NVM1 packing, recovery derivation, and NVR1 packing.
- Authentication failures after modifying ciphertext, tag, AAD, version, suite, vault ID, lookup token, record version, or key epoch.
- Re-wrap under a new epoch while confirming content ciphertext remains byte-for-byte unchanged.
- Reproduce the harness in current Chromium, Firefox, and WebKit builds. The Playwright WebKit build is not the branded Safari application; test supported target devices separately when available.

## Required reviewer report

For each finding, provide:

1. Severity: Critical / High / Medium / Low / Informational.
2. Affected section, field, algorithm, or code location.
3. Attacker prerequisites and a concrete security impact.
4. Reproducible reasoning or proof-of-concept where safe.
5. Required mitigation and whether it changes the protocol, implementation, or both.
6. Whether existing reference vectors and tests need to change.

Conclude with exactly one recommendation:

- **Approve for implementation:** no unresolved Critical/High findings and all agreed conditions are explicit.
- **Revise and resubmit:** findings require a protocol or threat-model change.
- **Reject:** the proposed construction should not proceed.

An approval is not a production security audit. The implementation, key lifecycle, browser integration, backup/recovery flow, and operational release must still receive appropriate review.

## Release gate

Do not implement or connect a production VaultCipher, do not store real user memories, and do not advertise E2EE/zero-knowledge guarantees until the independent protocol review has been completed, required changes have been resolved, and the browser/implementation failure tests pass.

No real user data, keys, recovery phrase, or production backup should be sent to the reviewer. The committed vectors use synthetic public test data only.
