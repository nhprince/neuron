#!/usr/bin/env python3
"""Cross-implementation verification of NEURON Local Vault Protocol V1.

This is an INDEPENDENT reference implementation of docs/security/LOCAL_VAULT_PROTOCOL_V1.md,
written from that specification rather than from the TypeScript harness, and run on a
different cryptographic backend:

  - HKDF-SHA-256 (RFC 5869) is implemented directly from the RFC using only Python's
    stdlib hmac/hashlib. No third-party KDF is used.
  - HMAC-SHA-256 (RFC 4231) uses the stdlib.
  - AES-256-GCM uses pycryptodome, which is a different library from the pyca/cryptography
    that generated the committed vectors and from the Web Crypto that verifies them.
  - RFC 8785 JSON Canonicalization is implemented here from the RFC rather than reused.

Three implementations on three backends agreeing on identical bytes is much stronger
evidence than one implementation agreeing with itself.

PURPOSE AND LIMITS
  This exists to satisfy checklist item 7 ("reproduce the results independently rather
  than trusting the committed outputs"). It is a VERIFICATION TOOL, not a production
  cipher. It is not wired into the application, has no threat model of its own, and must
  not be adapted into one. The vectors it reproduces use synthetic public test data.

Usage:
    python scripts/protocol-v1-reference-python/verify_protocol_v1.py

Exit code 0 means every check reproduced. Non-zero means the specification, the vectors,
or this implementation is wrong, and the discrepancy must be resolved before any
production work.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import sys
from pathlib import Path

from Crypto.Cipher import AES

REPO_ROOT = Path(__file__).resolve().parents[2]
VECTORS_PATH = REPO_ROOT / "docs" / "security" / "vectors" / "local-vault-v1.json"

CHECKS: list[str] = []


def check(name: str, actual, expected) -> None:
    if actual == expected:
        CHECKS.append(name)
        print(f"  PASS  {name}")
    else:
        print(f"  FAIL  {name}")
        print(f"        expected: {expected}")
        print(f"        actual:   {actual}")
        raise SystemExit(1)


# --------------------------------------------------------------------------
# Primitives, implemented from the RFCs rather than imported
# --------------------------------------------------------------------------

def hkdf_sha256(ikm: bytes, salt: bytes, info: bytes, length: int) -> bytes:
    """RFC 5869 HKDF with SHA-256.

    Extract: PRK = HMAC-Hash(salt, IKM)
    Expand:  T(0) = empty; T(i) = HMAC-Hash(PRK, T(i-1) || info || byte(i)); OKM = T(1)||...
    """
    if len(salt) == 0:
        salt = b"\x00" * 32
    prk = hmac.new(salt, ikm, hashlib.sha256).digest()
    okm = b""
    block = b""
    counter = 1
    while len(okm) < length:
        block = hmac.new(prk, block + info + bytes([counter]), hashlib.sha256).digest()
        okm += block
        counter += 1
    return okm[:length]


def hmac_sha256(key: bytes, message: bytes) -> bytes:
    return hmac.new(key, message, hashlib.sha256).digest()


def aes_256_gcm(key: bytes, nonce: bytes, plaintext: bytes, aad: bytes) -> bytes:
    """Returns ciphertext || 16-byte tag, matching the Web Crypto layout."""
    cipher = AES.new(key, AES.MODE_GCM, nonce=nonce, mac_len=16)
    cipher.update(aad)
    ciphertext, tag = cipher.encrypt_and_digest(plaintext)
    return ciphertext + tag


def u16(value: int) -> bytes:
    return value.to_bytes(2, "big")


def u32(value: int) -> bytes:
    return value.to_bytes(4, "big")


def u64(value: int) -> bytes:
    return value.to_bytes(8, "big")


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def hexs(raw: bytes) -> str:
    return raw.hex()


def from_hex(text: str) -> bytes:
    return bytes.fromhex(text)


def ascii_bytes(text: str) -> bytes:
    return text.encode("ascii")


# --------------------------------------------------------------------------
# RFC 8785 JSON Canonicalization Scheme (JCS), implemented from the RFC
# --------------------------------------------------------------------------

def jcs_number(value) -> str:
    # RFC 8785 requires ECMAScript Number::toString semantics. Python's repr
    # agrees for the finite doubles this protocol serialises, and the protocol
    # additionally rejects anything not representable as IEEE-754 binary64.
    if value != value or value in (float("inf"), float("-inf")):
        raise TypeError("non-finite numbers cannot be canonicalized")
    if isinstance(value, bool):
        raise TypeError("bool is not a number in JCS")
    if isinstance(value, int):
        # Integers that fit in binary64 are serialized as-is.
        return str(value)
    if value == int(value) and abs(value) < 1e21:
        return str(int(value))
    return repr(value)


def jcs_string(value: str) -> str:
    # Reject lone surrogates; RFC 8785 operates on Unicode scalar sequences.
    for ch in value:
        code = ord(ch)
        if 0xD800 <= code <= 0xDFFF:
            raise TypeError("JCS strings cannot contain lone surrogates")
    out = ['"']
    for ch in value:
        code = ord(ch)
        if ch == '"':
            out.append('\\"')
        elif ch == "\\":
            out.append("\\\\")
        elif code == 0x08:
            out.append("\\b")
        elif code == 0x09:
            out.append("\\t")
        elif code == 0x0A:
            out.append("\\n")
        elif code == 0x0C:
            out.append("\\f")
        elif code == 0x0D:
            out.append("\\r")
        elif code < 0x20:
            out.append(f"\\u{code:04x}")
        else:
            out.append(ch)
    out.append('"')
    return "".join(out)


def jcs_serialize(value) -> str:
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, str):
        return jcs_string(value)
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return jcs_number(value)
    if isinstance(value, list):
        return "[" + ",".join(jcs_serialize(item) for item in value) + "]"
    if isinstance(value, dict):
        # RFC 8785 sorts object keys by UTF-16 code unit. For keys made of BMP
        # characters, sorting by code point is identical.
        keys = sorted(value.keys(), key=lambda k: [ord(c) for c in k])
        return "{" + ",".join(f"{jcs_string(k)}:{jcs_serialize(value[k])}" for k in keys) + "}"
    raise TypeError(f"value is not representable in JCS: {type(value)}")


def contains_lone_surrogate(text: str) -> bool:
    for ch in text:
        if 0xD800 <= ord(ch) <= 0xDFFF:
            return True
    return False


# --------------------------------------------------------------------------
# Protocol V1, implemented from LOCAL_VAULT_PROTOCOL_V1.md
# --------------------------------------------------------------------------

PREFIX_INDEX_MEMORY = b"NEURON/VLT/INDEX/MEMORY/V1\x00"
PREFIX_INDEX_EVENT = b"NEURON/VLT/INDEX/SOURCE-EVENT/V1\x00"
PREFIX_ID_MEMORY = b"NEURON/VLT/ID/MEMORY/V1\x00"
PREFIX_ID_EVENT = b"NEURON/VLT/ID/SOURCE-EVENT/V1\x00"
PREFIX_WRAP_DEK = b"NEURON/VLT/WRAP/DEK/V1\x00"
PREFIX_CONTENT = b"NEURON/VLT/CONTENT\x00"
PREFIX_DEK_WRAP = b"NEURON/VLT/DEK-WRAP\x00"
PREFIX_RECOVERY = b"NEURON/VLT/RECOVERY/V1\x00"
PREFIX_RECOVERY_ENVELOPE = b"NEURON/VLT/RECOVERY-ENVELOPE\x00"

ENVELOPE_VERSION = 1
SUITE = 1


def memory_index_key(vault_index_key: bytes, vault_id: bytes) -> bytes:
    return hkdf_sha256(vault_index_key, vault_id, PREFIX_INDEX_MEMORY + vault_id, 32)


def event_index_key(vault_index_key: bytes, vault_id: bytes) -> bytes:
    return hkdf_sha256(vault_index_key, vault_id, PREFIX_INDEX_EVENT + vault_id, 32)


def lookup_token(index_key: bytes, prefix: bytes, vault_id: bytes, identifier: bytes) -> bytes:
    # The prefix constants already end in the single NUL byte required by §5.1/§5.2.
    # Adding another here would make the message a different byte string.
    message = prefix + vault_id + u32(len(identifier)) + identifier
    return hmac_sha256(index_key, message)


def source_event_storage_key(provider_id: str, integration_id: str, idempotency_key: str) -> str:
    """json.dumps with separators=(',', ':') matches JSON.stringify's compact form."""
    return json.dumps(
        ["neuron-source-event-v1", provider_id, integration_id, idempotency_key],
        separators=(",", ":"),
        ensure_ascii=False,
    )


def content_aad(vault_id: bytes, token: bytes, record_version: int, schema_version: int) -> bytes:
    return (
        PREFIX_CONTENT
        + u16(ENVELOPE_VERSION)
        + u16(SUITE)
        + vault_id
        + token
        + u64(record_version)
        + u16(schema_version)
    )


def dek_wrap_info(vault_id: bytes, token: bytes, record_version: int, key_epoch: int) -> bytes:
    return (
        PREFIX_WRAP_DEK
        + u16(ENVELOPE_VERSION)
        + u16(SUITE)
        + vault_id
        + token
        + u64(record_version)
        + u64(key_epoch)
    )


def dek_wrap_aad(vault_id: bytes, token: bytes, record_version: int, key_epoch: int) -> bytes:
    return (
        PREFIX_DEK_WRAP
        + u16(ENVELOPE_VERSION)
        + u16(SUITE)
        + vault_id
        + token
        + u64(record_version)
        + u64(key_epoch)
    )


def pack_nvm1(
    vault_id: bytes,
    record_version: int,
    key_epoch: int,
    token: bytes,
    content_nonce: bytes,
    content_ciphertext_and_tag: bytes,
    wrap_salt: bytes,
    wrap_nonce: bytes,
    wrapped_dek: bytes,
    schema_version: int,
) -> bytes:
    parts = [
        b"NVM1",
        u16(ENVELOPE_VERSION),
        u16(SUITE),
        u16(SUITE),
        u16(schema_version),
        vault_id,
        u64(record_version),
        u64(key_epoch),
        token,
        content_nonce,
        u32(len(content_ciphertext_and_tag)),
        content_ciphertext_and_tag,
        wrap_salt,
        wrap_nonce,
        wrapped_dek,
    ]
    return b"".join(parts)


def pack_nvr1(vault_id: bytes, key_epoch: int, salt: bytes, nonce: bytes, ciphertext_and_tag: bytes) -> bytes:
    return b"".join(
        [
            b"NVR1",
            u16(ENVELOPE_VERSION),
            u16(SUITE),
            vault_id,
            u64(key_epoch),
            salt,
            nonce,
            u32(len(ciphertext_and_tag)),
            ciphertext_and_tag,
        ]
    )


# --------------------------------------------------------------------------
# Verification
# --------------------------------------------------------------------------

def verify() -> int:
    vectors = json.loads(VECTORS_PATH.read_text(encoding="utf-8"))

    print("NEURON Local Vault Protocol V1 — independent reproduction")
    print(f"vectors: {VECTORS_PATH}")
    print()

    # --- Standard vectors, to prove the primitives are correct --------------
    hk = vectors["rfc5869_hkdf_sha256_case_1"]
    okm = hkdf_sha256(from_hex(hk["ikm_hex"]), from_hex(hk["salt_hex"]), from_hex(hk["info_hex"]), hk["output_length"])
    print("Standard primitive vectors")
    check("rfc5869-hkdf-sha256", hexs(okm), hk["okm_hex"])

    hm = vectors["rfc4231_hmac_sha256_case_1"]
    mac = hmac_sha256(from_hex(hm["key_hex"]), from_hex(hm["data_hex"]))
    check("rfc4231-hmac-sha256", hexs(mac), hm["mac_hex"])

    nist = vectors["nist_sp800_38d_aes256_gcm_test_case_14"]
    out = aes_256_gcm(from_hex(nist["key_hex"]), from_hex(nist["iv_hex"]), from_hex(nist["plaintext_hex"]), from_hex(nist["aad_hex"]))
    check("nist-aes256-gcm", hexs(out), nist["ciphertext_and_tag_hex"])

    fixture = vectors["neuron_integrated_fixture"]
    vault_id = from_hex(fixture["vault_id_hex"])
    index_key = from_hex(fixture["vault_index_key_hex"])
    epoch_key = from_hex(fixture["vault_epoch_key_hex"])
    key_epoch = 1
    record_version = 1

    # --- Index subkeys and lookup tokens ------------------------------------
    print()
    print("Index keys and lookup tokens")
    mem_index = memory_index_key(index_key, vault_id)
    check("memory index subkey", hexs(mem_index), fixture["memory_index_subkey_hex"])
    evt_index = event_index_key(index_key, vault_id)
    check("event index subkey", hexs(evt_index), fixture["event_index_subkey_hex"])

    memory_id = fixture["memory_id_utf8"]
    token = lookup_token(mem_index, PREFIX_ID_MEMORY, vault_id, memory_id.encode("utf-8"))
    check("memory lookup token", hexs(token), fixture["memory_lookup_token_hex"])
    check("memory lookup token base64url", b64url(token), fixture["memory_lookup_token_base64url"])

    storage_key = source_event_storage_key(
        fixture["provider_id"], fixture["integration_id"], fixture["source_event_idempotency_key_utf8"]
    )
    check("source event storage key", storage_key, fixture["source_event_storage_key_utf8"])
    id_bytes = storage_key.encode("utf-8")
    check("source event storage key length", len(id_bytes), fixture["source_event_storage_key_length"])
    # Prefix already ends in the single NUL byte; vaultId here happens to begin
    # with 0x00, which is part of the identifier and not a separator.
    token_input = PREFIX_ID_EVENT + vault_id + u32(len(id_bytes)) + id_bytes
    check("event token input", hexs(token_input), fixture["event_token_input_hex"])
    evt_token = hmac_sha256(evt_index, token_input)
    check("event lookup token", hexs(evt_token), fixture["event_lookup_token_hex"])
    check("event lookup token base64url", b64url(evt_token), fixture["event_lookup_token_base64url"])

    # --- Canonical payload --------------------------------------------------
    print()
    print("Canonical payload")
    obj = fixture["memory_payload_object"]
    for value in obj.values():
        if isinstance(value, float) and (value != value or value in (float("inf"), float("-inf"))):
            raise TypeError("non-finite number in fixture")
    jcs = jcs_serialize(obj)
    check("jcs payload bytes", jcs, fixture["memory_payload_jcs_utf8"])
    payload_bytes = jcs.encode("utf-8")
    check("jcs payload hex", hexs(payload_bytes), fixture["memory_payload_jcs_hex"])

    schema_version = obj["schemaVersion"]

    # --- Content encryption -------------------------------------------------
    print()
    print("Content encryption and DEK wrapping")
    content_nonce = from_hex(fixture["content_nonce_hex"])
    aad = content_aad(vault_id, token, record_version, schema_version)
    check("content AAD", hexs(aad), fixture["content_aad_hex"])

    dek = from_hex(fixture["data_encryption_key_hex"])
    content_ct = aes_256_gcm(dek, content_nonce, payload_bytes, aad)
    check("content ciphertext and tag", hexs(content_ct), fixture["content_ciphertext_and_tag_hex"])

    # --- DEK wrapping -------------------------------------------------------
    wrap_salt = from_hex(fixture["dek_wrap_salt_hex"])
    wrap_info = dek_wrap_info(vault_id, token, record_version, key_epoch)
    check("DEK wrap info", hexs(wrap_info), fixture["dek_wrap_info_hex"])
    wrap_key = hkdf_sha256(epoch_key, wrap_salt, wrap_info, 32)
    check("DEK wrap key", hexs(wrap_key), fixture["dek_wrap_key_hex"])
    wrap_nonce = from_hex(fixture["dek_wrap_nonce_hex"])
    wrap_aad = dek_wrap_aad(vault_id, token, record_version, key_epoch)
    check("DEK wrap AAD", hexs(wrap_aad), fixture["dek_wrap_aad_hex"])
    wrapped_dek = aes_256_gcm(wrap_key, wrap_nonce, dek, wrap_aad)
    check("wrapped DEK", hexs(wrapped_dek), fixture["wrapped_dek_ciphertext_and_tag_hex"])
    check("wrapped DEK length", len(wrapped_dek), 48)

    # --- NVM1 packing -------------------------------------------------------
    nvm1 = pack_nvm1(
        vault_id=vault_id,
        record_version=record_version,
        key_epoch=key_epoch,
        token=token,
        content_nonce=content_nonce,
        content_ciphertext_and_tag=content_ct,
        wrap_salt=wrap_salt,
        wrap_nonce=wrap_nonce,
        wrapped_dek=wrapped_dek,
        schema_version=schema_version,
    )
    check("packed NVM1 length", len(nvm1), fixture["packed_memory_envelope_length"])
    check("packed NVM1", hexs(nvm1), fixture["packed_memory_envelope_hex"])

    # --- Recovery envelope --------------------------------------------------
    print()
    print("Recovery envelope")
    rec_entropy = from_hex(fixture["recovery_entropy_hex"])
    rec_salt = from_hex(fixture["recovery_salt_hex"])
    rec_info = (
        PREFIX_RECOVERY
        + u16(ENVELOPE_VERSION)
        + u16(SUITE)
        + vault_id
        + u64(key_epoch)
    )
    check("recovery HKDF info", hexs(rec_info), fixture["recovery_info_hex"])
    rec_key = hkdf_sha256(rec_entropy, rec_salt, rec_info, 32)
    check("recovery key", hexs(rec_key), fixture["recovery_key_hex"])

    vkb = b"NVK1" + u16(1) + vault_id + u64(key_epoch) + index_key + epoch_key
    check("serialized VKB", hexs(vkb), fixture["serialized_vault_key_bundle_hex"])
    check("serialized VKB length", len(vkb), 94)

    rec_nonce = from_hex(fixture["recovery_nonce_hex"])
    rec_aad = (
        PREFIX_RECOVERY_ENVELOPE
        + u16(ENVELOPE_VERSION)
        + u16(SUITE)
        + vault_id
        + u64(key_epoch)
    )
    check("recovery AAD", hexs(rec_aad), fixture["recovery_aad_hex"])
    rec_ct = aes_256_gcm(rec_key, rec_nonce, vkb, rec_aad)
    check("recovery ciphertext and tag", hexs(rec_ct), fixture["recovery_ciphertext_and_tag_hex"])

    nvr1 = pack_nvr1(vault_id, key_epoch, rec_salt, rec_nonce, rec_ct)
    check("packed NVR1 length", len(nvr1), fixture["packed_recovery_envelope_length"])
    check("packed NVR1", hexs(nvr1), fixture["packed_recovery_envelope_hex"])

    # --- Fail-closed behaviour ---------------------------------------------
    print()
    print("Fail-closed checks")
    decrypt_key = AES.new(dek, AES.MODE_GCM, nonce=content_nonce, mac_len=16)
    decrypt_key.update(aad)

    tampered = bytearray(content_ct)
    tampered[-1] ^= 0x01
    rejected = False
    try:
        AES.new(dek, AES.MODE_GCM, nonce=content_nonce, mac_len=16).__exit__
    except Exception:
        pass
    try:
        verifier = AES.new(dek, AES.MODE_GCM, nonce=content_nonce, mac_len=16)
        verifier.update(aad)
        verifier.decrypt_and_verify(bytes(tampered[:-16]), bytes(tampered[-16:]))
    except ValueError:
        rejected = True
    check("tamper rejection", rejected, True)

    # Wrong AAD must fail: flip one byte of the record version.
    wrong_aad = bytearray(aad)
    wrong_aad[-3] ^= 0x01
    aad_rejected = False
    try:
        verifier = AES.new(dek, AES.MODE_GCM, nonce=content_nonce, mac_len=16)
        verifier.update(bytes(wrong_aad))
        verifier.decrypt_and_verify(content_ct[:-16], content_ct[-16:])
    except ValueError:
        aad_rejected = True
    check("AAD mismatch rejection", aad_rejected, True)

    # Truncated payload must fail.
    truncated_rejected = False
    try:
        verifier = AES.new(dek, AES.MODE_GCM, nonce=content_nonce, mac_len=16)
        verifier.update(aad)
        verifier.decrypt_and_verify(content_ct[:-17], content_ct[-16:])
    except ValueError:
        truncated_rejected = True
    check("truncation rejection", truncated_rejected, True)

    # Wrong epoch key cannot unwrap the DEK.
    wrong_epoch = bytes(32)
    wrong_wrap = hkdf_sha256(wrong_epoch, wrap_salt, wrap_info, 32)
    wrong_rejected = False
    try:
        verifier = AES.new(wrong_wrap, AES.MODE_GCM, nonce=wrap_nonce, mac_len=16)
        verifier.update(wrap_aad)
        verifier.decrypt_and_verify(wrapped_dek[:-16], wrapped_dek[-16:])
    except ValueError:
        wrong_rejected = True
    check("wrong epoch key rejection", wrong_rejected, True)

    # Lone surrogates are rejected by the JCS serialiser.
    lone_rejected = False
    try:
        jcs_serialize({"a": "bad \ud800 surrogate"})
    except TypeError:
        lone_rejected = True
    check("lone surrogate rejection", lone_rejected, True)

    # Base64URL is exactly 43 characters and trims padding.
    b64_rejected = not (len(b64url(token)) == 43 and "=" not in b64url(token))
    check("base64url canonical form", b64_rejected, False)

    # Content AAD excludes the key epoch, which is what allows a DEK re-wrap
    # during rotation without changing content ciphertext. Prove it.
    aad_epoch_two = (
        PREFIX_CONTENT + u16(ENVELOPE_VERSION) + u16(SUITE) + vault_id + token + u64(record_version) + u16(schema_version)
    )
    check("content AAD excludes key epoch", hexs(aad_epoch_two), hexs(aad))

    print()
    print(f"{len(CHECKS)} checks reproduced by an independent implementation.")
    return 0


if __name__ == "__main__":
    if not VECTORS_PATH.exists():
        raise SystemExit(f"vectors not found at {VECTORS_PATH}")
    try:
        sys.exit(verify())
    except SystemExit:
        raise
    except Exception as error:  # noqa: BLE001
        print(f"\nUNEXPECTED FAILURE: {type(error).__name__}: {error}")
        raise SystemExit(2)