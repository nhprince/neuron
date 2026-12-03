import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { runProtocolVectorChecks } from "./test-support/protocol-v1-webcrypto.js";

const vectors = JSON.parse(
  readFileSync(
    new URL("../../../docs/security/vectors/local-vault-v1.json", import.meta.url),
    "utf8"
  )
) as Record<string, unknown>;

let checks: string[] = [];

beforeAll(async () => {
  checks = await runProtocolVectorChecks(vectors, webcrypto);
});

describe("NEURON Local Vault Protocol V1 Web Crypto vectors", () => {
  it("matches the published HKDF, HMAC, and AES-GCM vectors", () => {
    expect(checks).toEqual(expect.arrayContaining([
      "rfc5869-hkdf-sha256",
      "rfc4231-hmac-sha256",
      "nist-aes256-gcm"
    ]));
  });

  it("reproduces the provider-scoped lookup tokens", () => {
    expect(checks).toContain("lookup-tokens");
  });

  it("reproduces JCS payload bytes, content encryption, and DEK wrapping", () => {
    expect(checks).toEqual(expect.arrayContaining([
      "jcs-memory-payload",
      "content-encryption",
      "dek-wrapping"
    ]));
  });

  it("reproduces the packed memory and recovery envelopes", () => {
    expect(checks).toEqual(expect.arrayContaining([
      "packed-nvm1-envelope",
      "recovery-encryption",
      "packed-nvr1-envelope"
    ]));
  });

  it("rejects modified AES-GCM ciphertext", () => {
    expect(checks).toContain("tamper-rejection");
  });
});
