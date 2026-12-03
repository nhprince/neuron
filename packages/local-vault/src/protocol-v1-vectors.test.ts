import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sourceEventStorageKey } from "@neuron/memory-core";

type JsonRecord = Record<string, unknown>;

const vectors = JSON.parse(
  readFileSync(
    new URL("../../../docs/security/vectors/local-vault-v1.json", import.meta.url),
    "utf8"
  )
) as JsonRecord;

function record(value: unknown, label: string): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Vector field ${label} must be an object.`);
  }
  return value as JsonRecord;
}

function stringField(source: JsonRecord, key: string): string {
  const value = source[key];
  if (typeof value !== "string") throw new Error(`Vector field ${key} must be a string.`);
  return value;
}

function numberField(source: JsonRecord, key: string): number {
  const value = source[key];
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new Error(`Vector field ${key} must be a safe integer.`);
  }
  return value;
}

function fromHex(value: string): Uint8Array {
  if (value.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(value)) {
    throw new Error("Invalid hexadecimal test-vector data.");
  }
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function toHex(value: Uint8Array): string {
  return Array.from(value)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
}

function u16(value: number): Uint8Array {
  return Uint8Array.of((value >>> 8) & 0xff, value & 0xff);
}

function u32(value: number): Uint8Array {
  return Uint8Array.of(
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff
  );
}

function u64(value: number): Uint8Array {
  let remaining = BigInt(value);
  const output = new Uint8Array(8);
  for (let index = 7; index >= 0; index -= 1) {
    output[index] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  return output;
}

function ascii(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

/**
 * Small test-only JCS oracle for JSON values. Production code must use a
 * reviewed RFC 8785 implementation rather than importing this test helper.
 */
function canonicalizeJcs(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";

  if (typeof value === "string") {
    for (let index = 0; index < value.length; index += 1) {
      const code = value.charCodeAt(index);
      if (code >= 0xd800 && code <= 0xdbff) {
        const next = value.charCodeAt(index + 1);
        if (index + 1 >= value.length || next < 0xdc00 || next > 0xdfff) {
          throw new TypeError("JCS strings cannot contain unpaired surrogates.");
        }
        index += 1;
      } else if (code >= 0xdc00 && code <= 0xdfff) {
        throw new TypeError("JCS strings cannot contain unpaired surrogates.");
      }
    }
    return JSON.stringify(value);
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("JCS cannot serialize non-finite numbers.");
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(canonicalizeJcs).join(",")}]`;
  }

  if (typeof value === "object" && value !== null) {
    const object = value as Record<string, unknown>;
    const keys = Object.keys(object).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalizeJcs(object[key])}`).join(",")}}`;
  }

  throw new TypeError("Value is not representable in JCS JSON.");
}

async function deriveHkdf(
  inputKey: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  outputLength: number
): Promise<Uint8Array> {
  const key = await webcrypto.subtle.importKey("raw", inputKey, "HKDF", false, ["deriveBits"]);
  const bits = await webcrypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    outputLength * 8
  );
  return new Uint8Array(bits);
}

async function hmacSha256(keyBytes: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  const key = await webcrypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await webcrypto.subtle.sign("HMAC", key, message));
}

async function aesGcmEncrypt(
  keyBytes: Uint8Array,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  aad: Uint8Array
): Promise<Uint8Array> {
  const key = await webcrypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["encrypt"]);
  const result = await webcrypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData: aad, tagLength: 128 },
    key,
    plaintext
  );
  return new Uint8Array(result);
}

describe("NEURON Local Vault Protocol V1 Web Crypto vectors", () => {
  it("matches RFC 5869 HKDF-SHA-256 test case 1", async () => {
    const vector = record(vectors.rfc5869_hkdf_sha256_case_1, "rfc5869_hkdf_sha256_case_1");
    const ikm = fromHex(stringField(vector, "ikm_hex"));
    const salt = fromHex(stringField(vector, "salt_hex"));
    const info = fromHex(stringField(vector, "info_hex"));
    const actual = await deriveHkdf(
      ikm,
      salt,
      info,
      numberField(vector, "output_length")
    );
    expect(toHex(actual)).toBe(stringField(vector, "okm_hex"));
  });

  it("matches RFC 4231 HMAC-SHA-256 test case 1", async () => {
    const vector = record(vectors.rfc4231_hmac_sha256_case_1, "rfc4231_hmac_sha256_case_1");
    const actual = await hmacSha256(
      fromHex(stringField(vector, "key_hex")),
      fromHex(stringField(vector, "data_hex"))
    );
    expect(toHex(actual)).toBe(stringField(vector, "mac_hex"));
  });

  it("matches NIST SP 800-38D AES-256-GCM test case 14", async () => {
    const vector = record(
      vectors.nist_sp800_38d_aes256_gcm_test_case_14,
      "nist_sp800_38d_aes256_gcm_test_case_14"
    );
    const actual = await aesGcmEncrypt(
      fromHex(stringField(vector, "key_hex")),
      fromHex(stringField(vector, "iv_hex")),
      fromHex(stringField(vector, "plaintext_hex")),
      fromHex(stringField(vector, "aad_hex"))
    );
    expect(toHex(actual)).toBe(stringField(vector, "ciphertext_and_tag_hex"));
  });

  it("reproduces tokens, content encryption, DEK wrapping and packed NVM1/NVR1 envelopes", async () => {
    const fixture = record(vectors.neuron_integrated_fixture, "neuron_integrated_fixture");
    const vaultId = fromHex(stringField(fixture, "vault_id_hex"));
    const indexKey = fromHex(stringField(fixture, "vault_index_key_hex"));
    const epochKey = fromHex(stringField(fixture, "vault_epoch_key_hex"));
    const encoder = new TextEncoder();

    const memoryIndexKey = await deriveHkdf(
      indexKey,
      vaultId,
      concat(ascii("NEURON/VLT/INDEX/MEMORY/V1\0"), vaultId),
      32
    );
    expect(toHex(memoryIndexKey)).toBe(stringField(fixture, "memory_index_subkey_hex"));

    const memoryId = stringField(fixture, "memory_id_utf8");
    const memoryIdBytes = encoder.encode(memoryId);
    const memoryTokenInput = concat(
      ascii("NEURON/VLT/ID/MEMORY/V1\0"),
      vaultId,
      u32(memoryIdBytes.byteLength),
      memoryIdBytes
    );
    const memoryToken = await hmacSha256(memoryIndexKey, memoryTokenInput);
    expect(toHex(memoryToken)).toBe(stringField(fixture, "memory_lookup_token_hex"));
    expect(Buffer.from(memoryToken).toString("base64url")).toBe(
      stringField(fixture, "memory_lookup_token_base64url")
    );

    const eventIndexKey = await deriveHkdf(
      indexKey,
      vaultId,
      concat(ascii("NEURON/VLT/INDEX/SOURCE-EVENT/V1\0"), vaultId),
      32
    );
    expect(toHex(eventIndexKey)).toBe(stringField(fixture, "event_index_subkey_hex"));

    const eventStorageKey = sourceEventStorageKey({
      providerId: stringField(fixture, "provider_id"),
      integrationId: stringField(fixture, "integration_id"),
      idempotencyKey: stringField(fixture, "source_event_idempotency_key_utf8")
    });
    expect(eventStorageKey).toBe(stringField(fixture, "source_event_storage_key_utf8"));
    const eventStorageBytes = encoder.encode(eventStorageKey);
    expect(eventStorageBytes.byteLength).toBe(numberField(fixture, "source_event_storage_key_length"));
    const eventTokenInput = concat(
      ascii("NEURON/VLT/ID/SOURCE-EVENT/V1\0"),
      vaultId,
      u32(eventStorageBytes.byteLength),
      eventStorageBytes
    );
    expect(toHex(eventTokenInput)).toBe(stringField(fixture, "event_token_input_hex"));
    const eventToken = await hmacSha256(eventIndexKey, eventTokenInput);
    expect(toHex(eventToken)).toBe(stringField(fixture, "event_lookup_token_hex"));
    expect(Buffer.from(eventToken).toString("base64url")).toBe(
      stringField(fixture, "event_lookup_token_base64url")
    );

    const canonicalPayload = canonicalizeJcs(fixture.memory_payload_object);
    expect(canonicalPayload).toBe(stringField(fixture, "memory_payload_jcs_utf8"));
    const payloadBytes = encoder.encode(canonicalPayload);
    expect(toHex(payloadBytes)).toBe(stringField(fixture, "memory_payload_jcs_hex"));
    const contentAad = concat(
      ascii("NEURON/VLT/CONTENT\0"),
      u16(1),
      u16(1),
      vaultId,
      memoryToken,
      u64(1),
      u16(1)
    );
    expect(toHex(contentAad)).toBe(stringField(fixture, "content_aad_hex"));
    const contentNonce = fromHex(stringField(fixture, "content_nonce_hex"));
    const dek = fromHex(stringField(fixture, "data_encryption_key_hex"));
    const contentCiphertext = await aesGcmEncrypt(
      dek,
      contentNonce,
      payloadBytes,
      contentAad
    );
    expect(toHex(contentCiphertext)).toBe(stringField(fixture, "content_ciphertext_and_tag_hex"));

    const wrapSalt = fromHex(stringField(fixture, "dek_wrap_salt_hex"));
    const wrapInfo = concat(
      ascii("NEURON/VLT/WRAP/DEK/V1\0"),
      u16(1),
      u16(1),
      vaultId,
      memoryToken,
      u64(1),
      u64(1)
    );
    expect(toHex(wrapInfo)).toBe(stringField(fixture, "dek_wrap_info_hex"));
    const wrapKey = await deriveHkdf(epochKey, wrapSalt, wrapInfo, 32);
    expect(toHex(wrapKey)).toBe(stringField(fixture, "dek_wrap_key_hex"));
    const wrapNonce = fromHex(stringField(fixture, "dek_wrap_nonce_hex"));
    const wrapAad = concat(
      ascii("NEURON/VLT/DEK-WRAP\0"),
      u16(1),
      u16(1),
      vaultId,
      memoryToken,
      u64(1),
      u64(1)
    );
    expect(toHex(wrapAad)).toBe(stringField(fixture, "dek_wrap_aad_hex"));
    const wrappedDek = await aesGcmEncrypt(wrapKey, wrapNonce, dek, wrapAad);
    expect(toHex(wrappedDek)).toBe(stringField(fixture, "wrapped_dek_ciphertext_and_tag_hex"));

    const packedMemory = concat(
      ascii("NVM1"),
      u16(1), u16(1), u16(1), u16(1),
      vaultId,
      u64(1),
      u64(1),
      memoryToken,
      contentNonce,
      u32(contentCiphertext.byteLength),
      contentCiphertext,
      wrapSalt,
      wrapNonce,
      wrappedDek
    );
    expect(packedMemory.byteLength).toBe(numberField(fixture, "packed_memory_envelope_length"));
    expect(toHex(packedMemory)).toBe(stringField(fixture, "packed_memory_envelope_hex"));

    const recoveryEntropy = fromHex(stringField(fixture, "recovery_entropy_hex"));
    const recoverySalt = fromHex(stringField(fixture, "recovery_salt_hex"));
    const recoveryInfo = concat(
      ascii("NEURON/VLT/RECOVERY/V1\0"),
      u16(1),
      u16(1),
      vaultId,
      u64(1)
    );
    expect(toHex(recoveryInfo)).toBe(stringField(fixture, "recovery_info_hex"));
    const recoveryKey = await deriveHkdf(recoveryEntropy, recoverySalt, recoveryInfo, 32);
    expect(toHex(recoveryKey)).toBe(stringField(fixture, "recovery_key_hex"));

    const keyBundle = concat(
      ascii("NVK1"),
      u16(1),
      vaultId,
      u64(1),
      indexKey,
      epochKey
    );
    expect(toHex(keyBundle)).toBe(stringField(fixture, "serialized_vault_key_bundle_hex"));
    const recoveryNonce = fromHex(stringField(fixture, "recovery_nonce_hex"));
    const recoveryAad = concat(
      ascii("NEURON/VLT/RECOVERY-ENVELOPE\0"),
      u16(1),
      u16(1),
      vaultId,
      u64(1)
    );
    expect(toHex(recoveryAad)).toBe(stringField(fixture, "recovery_aad_hex"));
    const recoveryCiphertext = await aesGcmEncrypt(
      recoveryKey,
      recoveryNonce,
      keyBundle,
      recoveryAad
    );
    expect(toHex(recoveryCiphertext)).toBe(
      stringField(fixture, "recovery_ciphertext_and_tag_hex")
    );
    const packedRecovery = concat(
      ascii("NVR1"),
      u16(1),
      u16(1),
      vaultId,
      u64(1),
      recoverySalt,
      recoveryNonce,
      u32(recoveryCiphertext.byteLength),
      recoveryCiphertext
    );
    expect(packedRecovery.byteLength).toBe(numberField(fixture, "packed_recovery_envelope_length"));
    expect(toHex(packedRecovery)).toBe(stringField(fixture, "packed_recovery_envelope_hex"));
  });

  it("rejects modified ciphertext through AES-GCM authentication", async () => {
    const fixture = record(vectors.neuron_integrated_fixture, "neuron_integrated_fixture");
    const key = await webcrypto.subtle.importKey(
      "raw",
      fromHex(stringField(fixture, "data_encryption_key_hex")),
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );
    const ciphertext = fromHex(stringField(fixture, "content_ciphertext_and_tag_hex"));
    ciphertext[ciphertext.length - 1] ^= 0x01;
    await expect(webcrypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: fromHex(stringField(fixture, "content_nonce_hex")),
        additionalData: fromHex(stringField(fixture, "content_aad_hex")),
        tagLength: 128
      },
      key,
      ciphertext
    )).rejects.toBeDefined();
  });
});
