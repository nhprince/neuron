# NEURON Local Vault Protocol V1 — Binary Format and Test Plan

- **Status:** Draft protocol specification for independent review
- **Date:** 2026-12-03
- **Related decision:** [ADR-0007 — Local Vault Key Hierarchy and Recovery](../decisions/ADR-0007-LOCAL-VAULT-KEY-HIERARCHY.md)
- **Canonical architecture:** [Local Vault Security Architecture](LOCAL_VAULT_ARCHITECTURE.md)
- **Test vectors:** [local-vault-v1.json](vectors/local-vault-v1.json)
- **Independent review checklist:** [PROTOCOL_V1_REVIEW_CHECKLIST.md](PROTOCOL_V1_REVIEW_CHECKLIST.md)

> This document freezes a proposed byte-level format for review. It is not an implementation, a security certification, or permission to persist real user data. Do not treat the integrated vector as independently audited.

## 1. Scope and compatibility

Protocol V1 defines canonical memory serialization, vault-scoped lookup and source-event idempotency tokens, content encryption and DEK wrapping, the encrypted memory envelope carried by the existing local-vault interface, and vault-key-bundle serialization and recovery-envelope encryption.

It deliberately does not define cloud synchronization, multi-device enrollment, backup transport, anti-rollback checkpoints, device revocation ceremonies, or persistent browser unlock.

The existing TypeScript interface remains unchanged for this milestone:

- EncryptedMemoryPayload.envelopeVersion is 1.
- EncryptedMemoryPayload.keyEpoch is the current positive epoch.
- EncryptedMemoryPayload.ciphertext contains the complete packed NVM1 envelope below, not just the raw AES-GCM content ciphertext.
- EncryptedMemoryEnvelope.lookupToken is the canonical unpadded Base64URL encoding of the 32-byte memory lookup token.
- EncryptedMemoryEnvelope.recordVersion equals the encrypted MemoryItem version.

The outer metadata is duplicated inside the packed envelope. On read, every duplicate must match. A mismatch is an integrity failure; do not silently prefer either copy.

## 2. Fixed V1 algorithms and limits

V1 has no run-time algorithm negotiation. Reject unknown identifiers and versions.

| Identifier         |  Value | Meaning                                   |
| ------------------ | -----: | ----------------------------------------- |
| Envelope format    |   NVM1 | Encrypted memory envelope magic           |
| Recovery format    |   NVR1 | Recovery envelope magic                   |
| Key-bundle format  |   NVK1 | Serialized vault key bundle magic         |
| Envelope version   | 0x0001 | NVM1 version 1                            |
| Recovery version   | 0x0001 | NVR1 version 1                            |
| Key-bundle version | 0x0001 | NVK1 version 1                            |
| Content/wrap suite | 0x0001 | AES-256-GCM, 96-bit nonce, 128-bit tag    |
| KDF                |  Fixed | HKDF-SHA-256                              |
| Lookup MAC         |  Fixed | HMAC-SHA-256                              |
| Mnemonic           |  Fixed | BIP-39 English, 24 words, 256-bit entropy |

All multibyte integers are unsigned big-endian. Reject any integer that cannot be represented exactly as a JavaScript safe integer. Epoch and record versions must be positive.

CSPRNG output is required for vault IDs, all secret keys, DEKs, salts, and nonces. Browser implementations use the platform cryptographic random generator; do not substitute timestamps, Math.random, UUID text, or application PRNGs for key material.

Maximum canonical memory plaintext is 16 MiB. Maximum UTF-8 identifier length is 4,096 bytes. Implementations may set smaller limits but must not silently accept larger V1 values.

## 3. Canonical memory payload bytes

1. Validate the MemoryItem using the versioned shared schema.
2. Reject a non-safe-integer MemoryItem version and any non-finite number.
3. Canonicalize the parsed object with JSON Canonicalization Scheme (JCS), RFC 8785.
4. Encode the canonical JSON string as UTF-8 with no BOM and no trailing newline.
5. Encrypt exactly those bytes.

JCS/I-JSON constraints apply: no duplicate object property names, no invalid Unicode/lone surrogates, and numbers must be representable as IEEE-754 binary64. Larger integer values must be represented as strings in a future schema. Preserve Unicode strings as supplied; do not apply NFC/NFD normalization. Do not use ordinary JSON.stringify output as a substitute for a conforming JCS implementation unless that implementation is independently shown to conform to RFC 8785.

After decryption, decode strict UTF-8, parse JSON, validate the complete object against the expected MemoryItem schema version, and check its identity and record version against the envelope. Never return partial or schema-invalid plaintext.

## 4. Vault key bundle

The secret Vault Key Bundle (VKB) consists of two independently generated 32-byte keys:

- vaultIndexKey: stable across ordinary epoch rotations; used only to derive lookup-token keys.
- vaultEpochKey: replaced on epoch rotation; used only to derive per-envelope DEK-wrapping keys.

The keys must be independent CSPRNG outputs. Do not derive one from the other.

### 4.1 NVK1 serialization

The 94-byte NVK1 value is:

| Offset | Length | Field             |
| -----: | -----: | ----------------- |
|      0 |      4 | ASCII magic NVK1  |
|      4 |      2 | bundleVersion = 1 |
|      6 |     16 | vaultId           |
|     22 |      8 | keyEpoch          |
|     30 |     32 | vaultIndexKey     |
|     62 |     32 | vaultEpochKey     |

Reject unknown versions, incorrect lengths, zero epochs, and trailing bytes. This value is plaintext only in trusted client memory and inside an authenticated-encrypted recovery envelope. Never persist it as plaintext.

## 5. HKDF and lookup-token derivation

HKDF is RFC 5869 HKDF-SHA-256. In this document, HKDF(IKM, salt, info, 32) means HKDF-Extract followed by HKDF-Expand with output length 32 bytes.

### 5.1 Purpose-specific index keys

Let vaultId be exactly 16 bytes.

- memoryIndexKey = HKDF(vaultIndexKey, salt=vaultId, info=ASCII("NEURON/VLT/INDEX/MEMORY/V1") || 0x00 || vaultId, L=32)
- eventIndexKey = HKDF(vaultIndexKey, salt=vaultId, info=ASCII("NEURON/VLT/INDEX/SOURCE-EVENT/V1") || 0x00 || vaultId, L=32)

The domain strings are ASCII bytes. The final 0x00 is one NUL byte, not the two printable characters backslash and zero.

### 5.2 Token input and encoding

For each identifier:

- Reject empty values, invalid Unicode scalar sequences, and UTF-8 encodings longer than 4,096 bytes.
- Encode the exact string as UTF-8. Do not trim, case-fold, or Unicode-normalize it.
- Let identifierBytes be those UTF-8 bytes.

Memory token input:

ASCII("NEURON/VLT/ID/MEMORY/V1") || 0x00 || vaultId[16] || U32BE(length(identifierBytes)) || identifierBytes

Before token derivation, memory-core namespaces provider-local event identifiers with the exact sourceEventStorageKey function:

sourceEventStorageKey(event) = JSON.stringify([
"neuron-source-event-v1",
event.providerId,
event.integrationId,
event.idempotencyKey
])

The returned compact JSON string has no whitespace; its UTF-8 bytes are the identifierBytes for event token derivation. The three-element array is serialized using ECMAScript JSON string serialization as required by the JCS primitive-string rules in RFC 8785; no object-key ordering is involved. Each component must be nonempty and contain only Unicode scalar values (reject lone surrogates). Each component and the final compact tuple must encode to no more than 4,096 UTF-8 bytes. This prevents different runtimes from silently replacing malformed Unicode and prevents identical provider-local idempotency strings from colliding across different providers or integrations. Do not pass the raw idempotencyKey alone.

Event token input:

ASCII("NEURON/VLT/ID/SOURCE-EVENT/V1") || 0x00 || vaultId[16] || U32BE(length(identifierBytes)) || identifierBytes

The token is the full 32-byte HMAC-SHA-256 output using the corresponding derived index key. Do not truncate it.

Encode the token as RFC 4648 Base64URL without padding. The resulting 32-byte token is exactly 43 characters. Reject noncanonical encodings when decoding. Memory and event tokens use separate keys and separate message prefixes.

Stable tokens intentionally reveal equality/frequency patterns to anyone who can inspect the local store or sync metadata. They are not encryption and do not hide access patterns.

## 6. Memory encryption and DEK wrapping

For each immutable memory-record version:

1. Generate a fresh 32-byte DEK.
2. Generate a fresh 12-byte content nonce.
3. Encrypt the JCS payload with AES-256-GCM using the DEK, content nonce, Content AAD in §7.1, and a 128-bit tag.
4. Generate a fresh 32-byte DEK-wrap salt.
5. Derive a 32-byte one-use wrap key:
   - IKM = current vaultEpochKey
   - salt = DEK-wrap salt
   - info = ASCII("NEURON/VLT/WRAP/DEK/V1") || 0x00 || U16BE(envelopeVersion) || U16BE(wrapSuiteId) || vaultId[16] || memoryToken[32] || U64BE(recordVersion) || U64BE(keyEpoch)
6. Generate a fresh 12-byte wrap nonce.
7. Encrypt the 32-byte DEK with AES-256-GCM using the one-use wrap key, wrap nonce, and DEK-wrap AAD in §7.2. The output is exactly 48 bytes: 32 bytes ciphertext followed by the 16-byte tag.
8. Pack the fields using the NVM1 format in §8.

Every immutable record version gets a new DEK. Every DEK-wrap operation gets a new random salt, derived one-use key, and nonce. If encryption or storage fails, discard the attempt's DEK, salt, and nonces; a retry generates fresh values. Never reuse a key/nonce pair.

The content DEK is one-use. The derived wrap key is one-use. This avoids coordinating a global per-key GCM nonce counter across tabs/devices; it does not eliminate the need for a cryptographically secure random generator.

## 7. Authenticated associated data (AAD)

All AAD values are raw byte concatenations in the exact order shown. The fixed ASCII prefix includes one trailing NUL byte. Integer encodings are unsigned big-endian.

### 7.1 Content AAD

ASCII("NEURON/VLT/CONTENT") || 0x00 || U16BE(envelopeVersion) || U16BE(contentSuiteId) || vaultId[16] || memoryToken[32] || U64BE(recordVersion) || U16BE(payloadSchemaVersion)

The key epoch and DEK-wrap fields are deliberately excluded. That lets a retained DEK be re-wrapped during a key-epoch rotation without modifying the content ciphertext.

### 7.2 DEK-wrap AAD

ASCII("NEURON/VLT/DEK-WRAP") || 0x00 || U16BE(envelopeVersion) || U16BE(wrapSuiteId) || vaultId[16] || memoryToken[32] || U64BE(recordVersion) || U64BE(keyEpoch)

The key epoch and wrapping suite are authenticated in this layer. A wrap from another epoch, record, vault, or version must fail authentication.

### 7.3 Recovery AAD

ASCII("NEURON/VLT/RECOVERY-ENVELOPE") || 0x00 || U16BE(recoveryVersion) || U16BE(suiteId) || vaultId[16] || U64BE(keyEpoch)

Do not use ad-hoc JSON or ambiguous concatenation for AAD. No optional fields or field reordering are permitted in V1.

## 8. NVM1 packed memory envelope

The existing EncryptedMemoryPayload.ciphertext stores this entire byte string. The header is visible metadata, not encrypted. The encrypted payload and wrapped DEK follow it.

|        Offset |   Length | Field                                 |
| ------------: | -------: | ------------------------------------- |
|             0 |        4 | ASCII magic NVM1                      |
|             4 |        2 | envelopeVersion = 1                   |
|             6 |        2 | contentSuiteId = 1                    |
|             8 |        2 | wrapSuiteId = 1                       |
|            10 |        2 | payloadSchemaVersion                  |
|            12 |       16 | vaultId                               |
|            28 |        8 | recordVersion                         |
|            36 |        8 | keyEpoch                              |
|            44 |       32 | raw memory lookup token               |
|            76 |       12 | contentNonce                          |
|            88 |        4 | contentCiphertextAndTagLength (U32BE) |
|            92 | variable | contentCiphertextAndTag               |
| after content |       32 | dekWrapSalt                           |
|          next |       12 | dekWrapNonce                          |
|          next |       48 | wrappedDEK                            |

The content ciphertext length includes its 16-byte authentication tag. It must be at least 16 and no more than 16 MiB + 16. Total envelope length must equal 184 + contentCiphertextAndTagLength. Reject truncated data, trailing bytes, impossible lengths, unknown suite IDs, invalid integers, and any mismatch against outer IndexedDB metadata.

Before decryption, compare the packed header's version, epoch, record version, and raw token with the outer EncryptedMemoryEnvelope fields. Also compare the decoded outer token to the token recomputed from the decrypted MemoryItem ID.

The storage adapter continues to treat the whole packed NVM1 value as opaque bytes. It must not parse or rewrite the cryptographic fields.

## 9. BIP-39 recovery and NVR1 envelope

The user-facing recovery secret is BIP-39 English with 24 words, representing 256 bits of randomly generated entropy plus its checksum. Use a maintained BIP-39 implementation for mnemonic-to-entropy and entropy-to-mnemonic conversion. The mnemonic profile is BIP-39 English with 24 words. The profile is fixed by NEURON Protocol V1; this does not imply a separate BIP-39 version.

**Important:** Decode the 24-word mnemonic to its original 32-byte entropy and feed that entropy directly into the HKDF operation below. Do not call the BIP-39 mnemonic-to-seed PBKDF2 function; V1 does not use the BIP-39 seed derivation. This is a NEURON recovery key, not a cryptocurrency wallet seed.

### 9.1 Recovery key derivation

Generate a fresh 32-byte recovery salt and 12-byte recovery nonce every time a recovery envelope is created.

- IKM = decoded BIP-39 entropy (32 bytes)
- salt = recovery salt (32 bytes)
- info = ASCII("NEURON/VLT/RECOVERY/V1") || 0x00 || U16BE(recoveryVersion) || U16BE(suiteId) || vaultId[16] || U64BE(keyEpoch)
- output = HKDF-SHA-256, 32 bytes

Encrypt the 94-byte NVK1 serialized bundle with AES-256-GCM using this recovery key, the recovery nonce, and Recovery AAD in §7.3. Ciphertext plus tag is exactly 110 bytes.

Recreate the recovery envelope whenever vaultEpochKey/keyEpoch changes. The recovery secret is never uploaded or persisted in browser storage, telemetry, logs, analytics, or error reports.

### 9.2 NVR1 packed recovery envelope

| Offset | Length | Field                         |
| -----: | -----: | ----------------------------- |
|      0 |      4 | ASCII magic NVR1              |
|      4 |      2 | recoveryVersion = 1           |
|      6 |      2 | suiteId = 1 (AES-256-GCM)     |
|      8 |     16 | vaultId                       |
|     24 |      8 | keyEpoch                      |
|     32 |     32 | recoverySalt                  |
|     64 |     12 | recoveryNonce                 |
|     76 |      4 | ciphertextAndTagLength = 110  |
|     80 |    110 | encrypted NVK1 bundle and tag |

NVR1 is exactly 190 bytes in V1. Reject other lengths, versions, suite IDs, invalid epochs, and trailing data.

A recovery secret unlocks the key bundle; it does not restore missing ciphertext. In the initial local-only milestone, clearing the browser profile destroys the stored encrypted memories. A separately exported encrypted vault backup is required for clean-profile restore; that backup feature is not yet implemented.

## 10. Key rotation semantics

Normal epoch rotation replaces vaultEpochKey, increments keyEpoch, re-wraps each retained DEK using a fresh wrap salt and nonce, and issues a new NVR1 recovery envelope. The content ciphertext remains unchanged because Content AAD excludes keyEpoch.

The vaultIndexKey and all lookup tokens remain stable across ordinary epoch rotations. Compromise of vaultIndexKey requires a separate full re-index migration; it must not be treated as routine epoch rotation.

This document does not make device revocation or multi-device sync safe by itself. Offline devices, old backups, copied keys, tombstones, and rollback require a separately reviewed trust/checkpoint protocol.

### 10.1 Recovery-secret compromise

Reissuing a recovery envelope alone does not revoke an old recovery secret: an attacker may already have copied the previous NVR1 envelope and ciphertext. Treat compromise of the recovery secret plus access to its recovery envelope as compromise of the complete Vault Key Bundle.

After confirmed recovery-secret compromise, the trusted owner must create a new independent index key, epoch key, and recovery secret; rebuild all memory and event lookup tokens; re-encrypt retained records under fresh per-version DEKs; create a new recovery envelope; and invalidate old device credentials/envelopes under a separately reviewed revocation protocol. This is a full vault-key migration, not a routine epoch rotation.

No rotation can make previously copied plaintext or ciphertext confidential again to an attacker who already obtained the old keys and data. Old backups and copies remain exposed. The user-facing incident flow must state this limitation, and the migration must be tested before it is offered.

## 11. Required vector and failure tests

The machine-readable vectors are in vectors/local-vault-v1.json. The suite must verify:

1. RFC 5869 HKDF-SHA-256 test case 1.
2. RFC 4231 HMAC-SHA-256 test case 1.
3. NIST SP 800-38D AES-256-GCM test case 14.
4. Both derived index subkeys and both lookup tokens from the integrated fixture.
5. Canonical JCS payload bytes.
6. Content AAD, AES-GCM output and tag.
7. DEK-wrap HKDF info/key, AAD, output and tag.
8. Exact NVM1 packed bytes and length.
9. Recovery HKDF info/key, VKB bytes, recovery AAD, output and NVR1 packed bytes.
10. Wrong key, wrong vault ID/token/version/epoch/AAD, modified tag, truncated data, appended bytes, unknown suite/version, malformed UTF-8, noncanonical Base64URL, and schema-invalid plaintext all fail closed.
11. Re-enveloping a DEK under a new epoch changes only wrap metadata/wrapped DEK and preserves content ciphertext byte-for-byte.
12. Every retry generates new DEKs/salts/nonces; no AES-GCM key/nonce pair is reused.

The integrated vector uses intentionally predictable synthetic values. It proves deterministic encoding and a reference implementation calculation, not production randomness or security.

## 12. Review gates and references

This V1 specification requires independent review before code implementation. In particular, review the random one-use DEK/wrap-key assumptions, GCM usage bounds, HKDF context construction, deterministic token leakage, recovery UX, BIP-39 entropy handling, header exposure, and the exact AAD format.

Two defects found by self-audit against the review checklist remain open and should be closed before or alongside the independent review:

- The lookup-token message layout is easy to misread as carrying a second NUL separator; it carries exactly one. See SELF-1 in the self-audit. State the layout as a single byte sequence with a worked hex example.
- The `sourceEventStorageKey` tuple is defined by reference to `JSON.stringify`, whose escaping is not identical to the JCS rules being cited, notably for U+2028 and U+2029. See SELF-2. Specify the escape set directly, and add a tuple vector containing those characters.

An epoch-rotation test required by §11 item 11 is also absent. See SELF-3.

- [RFC 5869 — HKDF](https://www.rfc-editor.org/rfc/rfc5869.html)
- [RFC 4231 — HMAC test vectors](https://www.rfc-editor.org/rfc/rfc4231.html)
- [RFC 8785 — JSON Canonicalization Scheme](https://www.rfc-editor.org/rfc/rfc8785.html)
- [NIST SP 800-38D — GCM and GMAC](https://csrc.nist.gov/pubs/sp/800/38/d/final)
- [BIP-39 mnemonic code](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki)
- [MDN — Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API)
