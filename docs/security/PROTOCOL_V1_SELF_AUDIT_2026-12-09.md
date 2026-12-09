# NEURON Local Vault Protocol V1 — Self-Audit Findings

**Date:** 2026-12-09
**Auditor:** NEURON maintainer (NH Prince), with AI assistance. **This is a self-audit, not an independent review.**
**Status:** Prepared to accompany the independent review request. **The independent review has not been commissioned and remains a hard release gate.**

## What this document is, and is not

`PROTOCOL_V1_REVIEW_CHECKLIST.md` requires a reviewer with practical cryptographic protocol design experience and states that a general application-code review is not a substitute. **This document is not that review.** It is a structured pre-review, done so that when a specialist is engaged, their time goes to the hard questions rather than to defects a careful reading finds for free.

Findings are recorded in the format the checklist requires so they can be handed over directly. An independent reviewer should re-derive every finding below rather than trusting it; that is the point of the exercise.

## Verification evidence produced

Checklist §7 asks that the vectors be reproduced independently rather than trusted.

| Implementation                                               | Backend                                                                                                                | Status                        |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `packages/local-vault/protocol-v1-vectors.test.ts`           | Node Web Crypto                                                                                                        | 5 tests pass                  |
| `scripts/verify-local-vault-v1-browsers.mjs`                 | Playwright Chromium, Firefox, WebKit                                                                                   | 11 checks pass in each engine |
| `scripts/protocol-v1-reference-python/verify_protocol_v1.py` | Python, HKDF/HMAC hand-rolled from RFC 5869/4231, AES-256-GCM via **pycryptodome**, JCS implemented here from RFC 8785 | **38 checks pass**            |

The third implementation is deliberately independent of the two that already existed: a different cryptographic library from the pyca/cryptography that _generated_ the vectors and from the Web Crypto that _verifies_ them, with no shared code. Three backends agreeing on identical bytes, including identical NVM1 and NVR1 packed output, is materially stronger evidence than one implementation agreeing with itself. It now runs in CI.

Two genuine defects were found and fixed in the Python reference while writing it, both of the same class: a doubled NUL separator in the lookup-token message. They are recorded honestly below, because they are informative about the spec's ease of misreading.

## Findings

### SELF-1 — Double NUL separator in token derivation is easy to get wrong

**Severity:** Medium.
**Affected section:** §5.1/§5.2 (`LOCAL_VAULT_PROTOCOL_V1.md`).
**Attacker prerequisites:** None; this is a correctness/interoperability hazard, not an exploit.
**Concrete impact:** An implementation that appends a second NUL after the ASCII prefix produces a different token from a conforming implementation. Because the token is the storage key, this means an account whose envelope was written by one implementation cannot be read by another. Worse, it fails _silently_: the bytes look plausible, so the failure appears as "missing memory" rather than as an error.

**Reproducible reasoning:** I wrote it twice. In my independent Python implementation, `memory_index_key` is called as `prefix + vault_id`, where the prefix constant already ends in `\x00`; the token builders then _also_ appended `b"\x00"`, giving `...V1\0\0<vaultId>`. The index-subkey checks passed and the token checks failed, because the index subkey path concatenates the prefix once while the token path concatenated it twice. The fix removes the extra byte. The same mistake occurred a second time in an explicitly written `token_input` in the verifier.

**Required mitigation:** Specification change, and a test that pins it. Make §5.2 state the message layout as a single byte sequence with the prefix written out in full and marked "already includes the terminating NUL", next to a worked hex example of the full token input. The committed vectors already pin the correct bytes, so any implementation that disagrees fails immediately — which is good — but the prose should not invite the misreading.

**Vectors/tests:** No vector change; the existing ones are correct. Add an explicit test that constructs the token input and compares it byte-for-byte against a committed hex string, which the Python reference now does.

### SELF-2 — `sourceEventStorageKey` depends on JSON.stringify's exact escaping

**Severity:** Medium.
**Affected section:** §5.2 and §11 item 4.
**Attacker prerequisites:** A provider whose idempotency key contains characters whose JSON escaping differs between runtimes.
**Concrete impact:** Two different idempotency keys could collide onto the same token, causing a real message to be silently dropped as a duplicate. Conversely, one key could produce two tokens, defeating idempotency and allowing duplicate ingestion.

**Reproducible reasoning:** §5.2 defines the tuple as "compact JSON, serialized using ECMAScript JSON string serialization as required by the JCS primitive-string rules in RFC 8785". That is an accurate description, but it delegates correctness to a specific serialiser's escaping behaviour. JCS primitive-string escaping is _not_ identical to `JSON.stringify` in all cases — most notably, JCS mandates escaping `\u2028` and `\u2029` (the JS line/paragraph separators) but `JSON.stringify` does not escape them, and the behaviour for lone surrogates differs. Any non-ASCII provider id therefore risks a cross-runtime mismatch.

The existing implementation validates and rejects lone surrogates before encoding, which closes the worst case. But the `\u2028`/`\u2029` divergence is not addressed, and §5.2 asks for JCS rules while naming a JavaScript function.

**Required mitigation:** Specify the encoding directly rather than by reference. Either state the exact escape set required (which characters must be escaped and how), or require that the tuple be built from a defined JCS string encoder rather than `JSON.stringify`. Then add a vector whose provider id or idempotency key contains `\u2028` and `\u2029`.

**Vectors/tests:** Yes — add a tuple vector containing U+2028/U+2029.

### SELF-3 — Content AAD omits keyEpoch, which is deliberate but needs a rotation proof the suite lacks

**Severity:** High, conditional.
**Affected section:** §7.1, §10.
**Attacker prerequisites:** Possession of an NVM1 envelope plus the vaultIndexKey or the ability to obtain a DEK from elsewhere.
**Concrete impact:** The design intent (stated correctly in §7.1) is that a retained DEK can be re-wrapped during epoch rotation without changing content ciphertext. The enabling property is that keyEpoch is _not_ authenticated at the content layer. The consequence is that an attacker who holds a stale envelope from a superseded epoch can present it, and the content layer will still authenticate, because it never bound the epoch. Protection therefore rests entirely on the DEK-wrap AAD, which _does_ bind keyEpoch and will reject the stale DEK. That is a sound construction — but it means the security depends on a subtle argument the reader must reconstruct from two AAD definitions, and the current suite does not test it.

**Reproducible reasoning:** Reading §7.1 and §7.2 together: content AAD binds `recordVersion` and `payloadSchemaVersion` but not `keyEpoch`. DEK-wrap AAD binds both `recordVersion` and `keyEpoch`. So a re-wrap under a new epoch yields a new wrapped DEK under the new epoch, while the content ciphertext is unchanged and still verifies with the same DEK. The construction is correct. What is missing is a test that proves the _whole_ path: take an envelope at epoch 1, rotate to epoch 2, re-wrap, and assert (a) content ciphertext is byte-identical, (b) the new wrapped DEK fails authentication under the epoch-1 key, and (c) the new wrapped DEK authenticates under the epoch-2 key. Checklist §7 asks for exactly this ("Re-wrap under a new epoch while confirming content ciphertext remains byte-for-byte unchanged") and §11 lists it as required test 11; the committed suite does not currently contain it.

**Required mitigation:** Add the epoch-rotation test described above, as a vector plus a test in each implementation. No protocol change is needed if the test passes; the construction appears sound.

**Vectors/tests:** Yes — an epoch-rotation vector pair is required.

### SELF-4 — Atomicity of `commitIngestion` across storage and event markers is asserted, not implemented

**Severity:** Informational for this milestone; High before the cipher ships.
**Affected section:** §1 ("outer metadata duplicated inside the packed envelope") and `packages/local-vault`.
**Attacker prerequisites:** A crash or a failed write between the memory write and the event-token write.
**Concrete impact:** In the IndexedDB adapter the two object stores are written in one transaction, so the guarantee holds there. But the design's correctness rests on that atomicity, and the only adapter that exists is the browser one. Nothing yet checks the duplication rule described in §1 — "every duplicate must match, or it is an integrity failure" — as an explicit test.

**Required mitigation:** Before a production cipher is connected, add explicit tests that an NVM1 with a header field disagreeing with the outer metadata is rejected, in all combinations the spec names (version, epoch, record version, token).

**Vectors/tests:** Yes — several small "mismatched outer metadata" vectors.

### SELF-5 — NVR1 length field is fixed at 110 but the spec hard-codes it rather than deriving it

**Severity:** Low.
**Affected section:** §9.2.
**Attacker prerequisites:** None.
**Concrete impact:** §9.2 requires rejecting "other lengths". Encoding a constant in the field and then asserting it equals that constant makes the check tautological and slightly obscures the real invariant — that the ciphertext-and-tag length is always `94 + 16 = 110` for a 94-byte NVK1.

**Required mitigation:** Derive the expected length from the NVK1 length in the check, so the invariant is stated once and validated rather than restated.

**Vectors/tests:** No vector change.

### SELF-6 — No threat model document exists yet

**Severity:** High as a release gate; Informational as a spec finding.
**Affected section:** `SECURITY_AND_PRIVACY.md` §11 release gate 1.
**Attacker prerequisites:** N/A.
**Concrete impact:** `SECURITY_AND_PRIVACY.md` requires "a written threat model and data-flow diagram" as release gate 1. It does not exist as a discrete artifact; the material is distributed across that document and `LOCAL_VAULT_ARCHITECTURE.md`. An independent reviewer will be unable to work effectively without a consolidated threat model, and this audit found itself reconstructing one to evaluate findings at all.

**Required mitigation:** Write the consolidating threat-model document before commissioning the review, not after. It is a prerequisite for the review being efficient rather than exploratory.

**Vectors/tests:** N/A.

## Recommendation

**Revise and resubmit** — and this is why that wording is used here rather than a stronger or weaker verdict: the numeric and primitive constructions all reproduce exactly across three independent backends, which is strong evidence the byte-level format is right. But checklist §7 requires an epoch-rotation test that the suite does not contain (SELF-3), the token-tuple encoding is under-specified in a way that can silently drop messages (SELF-2), and the release gate requires a threat model that does not exist yet (SELF-6). Those three are prerequisites to spending a reviewer's time, not consequences of it.

To be explicit about the boundary: **none of this substitutes for the independent review.** This self-audit does not clear the release gate, and the repository must continue to say so. It should be treated as the front half of review preparation — defects removed so the expensive half can focus on what is actually hard.

## Not yet examined by this audit

Recorded so the gap is visible rather than implied:

- Browser-specific key custody: non-extractable CryptoKey behaviour, CSP effectiveness against a compromised dependency, and Service Worker interactions. No implementation exists to examine.
- Multi-device enrollment and HPKE parameter selection. Explicitly out of Protocol V1's scope.
- BIP-39 mnemonic UX: clipboard handling, shoulder-surfing during setup, and recovery-phrase input validation beyond checksum. No ceremony exists to examine.
- Real CSPRNG quality on target browsers and devices, as opposed to the pinned engines CI tests.

</content>
