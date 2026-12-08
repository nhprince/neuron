/**
 * Cross-runtime Protocol V1 vector harness.
 *
 * This file deliberately uses only standard Web APIs so the same function can
 * run under Node Web Crypto and in Chromium, Firefox, and WebKit.
 * It is test support only, not a production vault implementation.
 */
export async function runProtocolVectorChecks(vectors, cryptoApi = globalThis.crypto) {
  const checks = [];
  const encoder = new TextEncoder();

  function object(value, name) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error(`Vector ${name} must be an object.`);
    }
    return value;
  }

  function str(source, key) {
    const value = source[key];
    if (typeof value !== "string") throw new Error(`Vector field ${key} must be a string.`);
    return value;
  }

  function num(source, key) {
    const value = source[key];
    if (typeof value !== "number" || !Number.isSafeInteger(value)) {
      throw new Error(`Vector field ${key} must be a safe integer.`);
    }
    return value;
  }

  function fromHex(value) {
    if (value.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(value)) {
      throw new Error("Invalid hexadecimal test-vector data.");
    }
    const bytes = new Uint8Array(value.length / 2);
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
    }
    return bytes;
  }

  function toHex(value) {
    return Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  function concat(...parts) {
    const output = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
    let offset = 0;
    for (const part of parts) {
      output.set(part, offset);
      offset += part.byteLength;
    }
    return output;
  }

  function u16(value) {
    return Uint8Array.of((value >>> 8) & 0xff, value & 0xff);
  }

  function u32(value) {
    return Uint8Array.of(
      (value >>> 24) & 0xff,
      (value >>> 16) & 0xff,
      (value >>> 8) & 0xff,
      value & 0xff
    );
  }

  function u64(value) {
    let remaining = BigInt(value);
    const output = new Uint8Array(8);
    for (let index = 7; index >= 0; index -= 1) {
      output[index] = Number(remaining & 0xffn);
      remaining >>= 8n;
    }
    return output;
  }

  function ascii(value) {
    return encoder.encode(value);
  }

  function expectHex(name, actual, expected) {
    const actualHex = toHex(actual);
    if (actualHex !== expected) {
      throw new Error(`${name} mismatch. Expected ${expected}; received ${actualHex}`);
    }
  }

  function base64Url(bytes) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function canonicalizeJcs(value) {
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
      const record = value;
      const keys = Object.keys(record).sort();
      return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalizeJcs(record[key])}`).join(",")}}`;
    }

    throw new TypeError("Value is not representable in JCS JSON.");
  }

  async function hkdf(ikm, salt, info, outputLength) {
    const key = await cryptoApi.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
    return new Uint8Array(
      await cryptoApi.subtle.deriveBits(
        { name: "HKDF", hash: "SHA-256", salt, info },
        key,
        outputLength * 8
      )
    );
  }

  async function hmac(keyBytes, message) {
    const key = await cryptoApi.subtle.importKey(
      "raw",
      keyBytes,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    return new Uint8Array(await cryptoApi.subtle.sign("HMAC", key, message));
  }

  async function aesGcmEncrypt(keyBytes, nonce, plaintext, aad) {
    const key = await cryptoApi.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, [
      "encrypt"
    ]);
    return new Uint8Array(
      await cryptoApi.subtle.encrypt(
        { name: "AES-GCM", iv: nonce, additionalData: aad, tagLength: 128 },
        key,
        plaintext
      )
    );
  }

  const hkdfVector = object(vectors.rfc5869_hkdf_sha256_case_1, "RFC5869");
  const hkdfResult = await hkdf(
    fromHex(str(hkdfVector, "ikm_hex")),
    fromHex(str(hkdfVector, "salt_hex")),
    fromHex(str(hkdfVector, "info_hex")),
    num(hkdfVector, "output_length")
  );
  expectHex("RFC 5869 HKDF-SHA-256", hkdfResult, str(hkdfVector, "okm_hex"));
  checks.push("rfc5869-hkdf-sha256");

  const hmacVector = object(vectors.rfc4231_hmac_sha256_case_1, "RFC4231");
  const hmacResult = await hmac(
    fromHex(str(hmacVector, "key_hex")),
    fromHex(str(hmacVector, "data_hex"))
  );
  expectHex("RFC 4231 HMAC-SHA-256", hmacResult, str(hmacVector, "mac_hex"));
  checks.push("rfc4231-hmac-sha256");

  const gcmVector = object(vectors.nist_sp800_38d_aes256_gcm_test_case_14, "NIST-GCM");
  const gcmResult = await aesGcmEncrypt(
    fromHex(str(gcmVector, "key_hex")),
    fromHex(str(gcmVector, "iv_hex")),
    fromHex(str(gcmVector, "plaintext_hex")),
    fromHex(str(gcmVector, "aad_hex"))
  );
  expectHex("NIST SP 800-38D AES-256-GCM", gcmResult, str(gcmVector, "ciphertext_and_tag_hex"));
  checks.push("nist-aes256-gcm");

  const fixture = object(vectors.neuron_integrated_fixture, "integrated fixture");
  const vaultId = fromHex(str(fixture, "vault_id_hex"));
  const indexKey = fromHex(str(fixture, "vault_index_key_hex"));
  const epochKey = fromHex(str(fixture, "vault_epoch_key_hex"));

  const memoryIndexKey = await hkdf(
    indexKey,
    vaultId,
    concat(ascii("NEURON/VLT/INDEX/MEMORY/V1\0"), vaultId),
    32
  );
  expectHex("memory index subkey", memoryIndexKey, str(fixture, "memory_index_subkey_hex"));

  const memoryIdBytes = encoder.encode(str(fixture, "memory_id_utf8"));
  const memoryTokenInput = concat(
    ascii("NEURON/VLT/ID/MEMORY/V1\0"),
    vaultId,
    u32(memoryIdBytes.byteLength),
    memoryIdBytes
  );
  const memoryToken = await hmac(memoryIndexKey, memoryTokenInput);
  expectHex("memory lookup token", memoryToken, str(fixture, "memory_lookup_token_hex"));
  if (base64Url(memoryToken) !== str(fixture, "memory_lookup_token_base64url")) {
    throw new Error("Memory lookup token Base64URL mismatch.");
  }

  const eventIndexKey = await hkdf(
    indexKey,
    vaultId,
    concat(ascii("NEURON/VLT/INDEX/SOURCE-EVENT/V1\0"), vaultId),
    32
  );
  expectHex("event index subkey", eventIndexKey, str(fixture, "event_index_subkey_hex"));

  const eventStorageKey = JSON.stringify([
    "neuron-source-event-v1",
    str(fixture, "provider_id"),
    str(fixture, "integration_id"),
    str(fixture, "source_event_idempotency_key_utf8")
  ]);
  if (eventStorageKey !== str(fixture, "source_event_storage_key_utf8")) {
    throw new Error("Source event storage-key serialization mismatch.");
  }
  const eventStorageBytes = encoder.encode(eventStorageKey);
  if (eventStorageBytes.byteLength !== num(fixture, "source_event_storage_key_length")) {
    throw new Error("Source event storage-key length mismatch.");
  }
  const eventTokenInput = concat(
    ascii("NEURON/VLT/ID/SOURCE-EVENT/V1\0"),
    vaultId,
    u32(eventStorageBytes.byteLength),
    eventStorageBytes
  );
  expectHex("event token input", eventTokenInput, str(fixture, "event_token_input_hex"));
  const eventToken = await hmac(eventIndexKey, eventTokenInput);
  expectHex("event lookup token", eventToken, str(fixture, "event_lookup_token_hex"));
  if (base64Url(eventToken) !== str(fixture, "event_lookup_token_base64url")) {
    throw new Error("Event lookup token Base64URL mismatch.");
  }
  checks.push("lookup-tokens");

  const canonicalPayload = canonicalizeJcs(fixture.memory_payload_object);
  if (canonicalPayload !== str(fixture, "memory_payload_jcs_utf8")) {
    throw new Error("Canonical JCS memory payload mismatch.");
  }
  const payloadBytes = encoder.encode(canonicalPayload);
  expectHex("JCS memory payload bytes", payloadBytes, str(fixture, "memory_payload_jcs_hex"));
  checks.push("jcs-memory-payload");

  const contentNonce = fromHex(str(fixture, "content_nonce_hex"));
  const contentAad = concat(
    ascii("NEURON/VLT/CONTENT\0"),
    u16(1),
    u16(1),
    vaultId,
    memoryToken,
    u64(1),
    u16(1)
  );
  expectHex("content AAD", contentAad, str(fixture, "content_aad_hex"));
  const dek = fromHex(str(fixture, "data_encryption_key_hex"));
  const contentCiphertext = await aesGcmEncrypt(dek, contentNonce, payloadBytes, contentAad);
  expectHex(
    "memory content ciphertext",
    contentCiphertext,
    str(fixture, "content_ciphertext_and_tag_hex")
  );
  checks.push("content-encryption");

  const wrapSalt = fromHex(str(fixture, "dek_wrap_salt_hex"));
  const wrapInfo = concat(
    ascii("NEURON/VLT/WRAP/DEK/V1\0"),
    u16(1),
    u16(1),
    vaultId,
    memoryToken,
    u64(1),
    u64(1)
  );
  expectHex("DEK wrap HKDF info", wrapInfo, str(fixture, "dek_wrap_info_hex"));
  const wrapKey = await hkdf(epochKey, wrapSalt, wrapInfo, 32);
  expectHex("DEK wrap key", wrapKey, str(fixture, "dek_wrap_key_hex"));
  const wrapNonce = fromHex(str(fixture, "dek_wrap_nonce_hex"));
  const wrapAad = concat(
    ascii("NEURON/VLT/DEK-WRAP\0"),
    u16(1),
    u16(1),
    vaultId,
    memoryToken,
    u64(1),
    u64(1)
  );
  expectHex("DEK wrap AAD", wrapAad, str(fixture, "dek_wrap_aad_hex"));
  const wrappedDek = await aesGcmEncrypt(wrapKey, wrapNonce, dek, wrapAad);
  expectHex("wrapped DEK", wrappedDek, str(fixture, "wrapped_dek_ciphertext_and_tag_hex"));
  checks.push("dek-wrapping");

  const packedMemory = concat(
    ascii("NVM1"),
    u16(1),
    u16(1),
    u16(1),
    u16(1),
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
  if (packedMemory.byteLength !== num(fixture, "packed_memory_envelope_length")) {
    throw new Error("Packed NVM1 length mismatch.");
  }
  expectHex("packed NVM1 envelope", packedMemory, str(fixture, "packed_memory_envelope_hex"));
  checks.push("packed-nvm1-envelope");

  const recoveryEntropy = fromHex(str(fixture, "recovery_entropy_hex"));
  const recoverySalt = fromHex(str(fixture, "recovery_salt_hex"));
  const recoveryInfo = concat(ascii("NEURON/VLT/RECOVERY/V1\0"), u16(1), u16(1), vaultId, u64(1));
  expectHex("recovery HKDF info", recoveryInfo, str(fixture, "recovery_info_hex"));
  const recoveryKey = await hkdf(recoveryEntropy, recoverySalt, recoveryInfo, 32);
  expectHex("recovery key", recoveryKey, str(fixture, "recovery_key_hex"));

  const keyBundle = concat(ascii("NVK1"), u16(1), vaultId, u64(1), indexKey, epochKey);
  expectHex("serialized key bundle", keyBundle, str(fixture, "serialized_vault_key_bundle_hex"));
  const recoveryNonce = fromHex(str(fixture, "recovery_nonce_hex"));
  const recoveryAad = concat(
    ascii("NEURON/VLT/RECOVERY-ENVELOPE\0"),
    u16(1),
    u16(1),
    vaultId,
    u64(1)
  );
  expectHex("recovery AAD", recoveryAad, str(fixture, "recovery_aad_hex"));
  const recoveryCiphertext = await aesGcmEncrypt(
    recoveryKey,
    recoveryNonce,
    keyBundle,
    recoveryAad
  );
  expectHex(
    "recovery ciphertext",
    recoveryCiphertext,
    str(fixture, "recovery_ciphertext_and_tag_hex")
  );
  checks.push("recovery-encryption");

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
  if (packedRecovery.byteLength !== num(fixture, "packed_recovery_envelope_length")) {
    throw new Error("Packed NVR1 length mismatch.");
  }
  expectHex(
    "packed NVR1 recovery envelope",
    packedRecovery,
    str(fixture, "packed_recovery_envelope_hex")
  );
  checks.push("packed-nvr1-envelope");

  const decryptKey = await cryptoApi.subtle.importKey("raw", dek, { name: "AES-GCM" }, false, [
    "decrypt"
  ]);
  const tampered = Uint8Array.from(contentCiphertext);
  tampered[tampered.length - 1] ^= 0x01;
  let rejected = false;
  try {
    await cryptoApi.subtle.decrypt(
      { name: "AES-GCM", iv: contentNonce, additionalData: contentAad, tagLength: 128 },
      decryptKey,
      tampered
    );
  } catch {
    rejected = true;
  }
  if (!rejected) throw new Error("AES-GCM accepted modified ciphertext.");
  checks.push("tamper-rejection");

  return checks;
}
