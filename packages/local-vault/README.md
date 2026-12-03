# Local vault adapters

This package contains the domain-to-vault repository boundary and browser persistence adapter.

## Current components

- `EncryptedMemoryRepository` adapts the memory engine's plaintext domain ports to an injected `VaultCipher` and `EncryptedVaultStore`.
- `IndexedDbEncryptedVaultStore` implements `EncryptedVaultStore` using browser IndexedDB.
- The IndexedDB schema has two object stores:
  - `memory-envelopes`: opaque lookup token, record version, envelope version, key epoch, and ciphertext bytes.
  - `processed-event-tokens`: opaque idempotency tokens only.

The adapter does not accept a `MemoryItem`, source transcript, raw provider identifier, encryption key, or recovery secret. It does not generate lookup tokens or perform encryption/decryption.

## Transaction guarantees

- Ingestion checks all memory and event-token keys inside one IndexedDB read/write transaction before writing either store. A duplicate key returns `false` and writes nothing.
- Memory updates read the current envelope and compare its record version within the same read/write transaction before replacing it.
- Tombstones remain ordinary versioned encrypted memory envelopes. The storage adapter exposes no physical-delete operation.
- Values are copied at the adapter boundary and validated when read back. Corrupt or unexpected records fail closed rather than being passed to the memory engine.

## Important security boundary

IndexedDB is persistent browser-profile storage, not a confidentiality boundary. This adapter stores ciphertext, but **it does not encrypt data**. Opaque lookup tokens and record metadata remain visible to the browser profile and can reveal equality/access patterns. A hostile same-origin script can access data that the unlocked application can access.

Do not connect this store to real user data until all of the following exist:

1. A reviewed production `VaultCipher` and finalized key/nonce/epoch/recovery design.
2. Independent security review of the protocol and implementation.
3. A trusted-client unlock/lock lifecycle and a documented XSS/supply-chain posture.
4. CI and browser-level tests for transaction semantics, corruption handling, backup/restore and migration behavior.

The adapter is intentionally not wired into the web preview. The Memory Library and Project Dossier continue to use synthetic in-memory fixtures.

## Basic construction

After the production cipher is implemented and reviewed, the intended composition is:

```ts
const store = new IndexedDbEncryptedVaultStore({
  databaseName: "neuron-local-vault"
});

const repository = new EncryptedMemoryRepository(store, reviewedVaultCipher);
```

`reviewedVaultCipher` is a future implementation, not an exported implementation in this repository today. Never replace it with the reversible test cipher in the repository test suite.
