import { describe, expect, it } from "vitest";
import { createApp } from "./app";
import { deviceRegistrationSchema, vaultEventSchema } from "@neuron/contracts";
import { InMemorySyncStore } from "@neuron/sync-core";

const ACCOUNT = "account-test";

/**
 * Each test builds its own app and store. The production app is a singleton, so a
 * store shared across tests would accumulate one caller's events into another's.
 */
function makeApp() {
  const store = new InMemorySyncStore();
  return { store, localApp: createApp(store) };
}

function registration(deviceId: string) {
  return deviceRegistrationSchema.parse({
    schemaVersion: 1,
    accountId: ACCOUNT,
    deviceId,
    label: `Device ${deviceId}`,
    publicKey: "cHVibGljLWtlec==",
    keyAgreementVersion: 1
  });
}

function vaultEvents(eventIds: string[], deviceId: string) {
  return eventIds.map((eventId) =>
    vaultEventSchema.parse({
      schemaVersion: 1,
      eventId,
      deviceId,
      envelopeVersion: 1,
      ciphertext: "Y2lwaGVydGV4dA==",
      ciphertextBytes: 11
    })
  );
}

describe("NEURON API foundation", () => {
  it("returns a healthy status", async () => {
    const { store, localApp } = makeApp();
    const response = await localApp.request("/health");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      service: "neuron-api",
      version: "0.1.0"
    });
  });

  it("does not claim unfinished capabilities are available", async () => {
    const { store, localApp } = makeApp();
    const response = await localApp.request("/v1/capabilities");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      phase: "foundation",
      capabilities: {
        memoryCapture: false,
        memoryRetrieval: false,
        encryptedSync: false,
        providerIntegrations: []
      }
    });
  });

  it("returns a consistent API not-found response", async () => {
    const { store, localApp } = makeApp();
    const response = await localApp.request("/does-not-exist");
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});

describe("device registration", () => {
  it("registers a device and lists it back", async () => {
    const { store, localApp } = makeApp();
    await store.registerDevice(registration("device-list"));

    const response = await localApp.request("/v1/devices", {
      headers: { "X-NEURON-Account": ACCOUNT }
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.devices.map((d: { deviceId: string }) => d.deviceId)).toContain("device-list");
  });

  it("requires an account header", async () => {
    const { store, localApp } = makeApp();
    const response = await localApp.request("/v1/devices");
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("ACCOUNT_REQUIRED");
  });

  it("rejects a malformed registration", async () => {
    const { store, localApp } = makeApp();
    const response = await localApp.request("/v1/devices", {
      method: "POST",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify({ schemaVersion: 1 })
    });

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_REQUEST");
  });

  it("treats the header account as authoritative over the body", async () => {
    const { store, localApp } = makeApp();
    const response = await localApp.request("/v1/devices", {
      method: "POST",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify({ ...registration("device-header"), accountId: "account-attacker" })
    });

    expect(response.status).toBe(201);
    const owned = await store.listDevices(ACCOUNT);
    const stolen = await store.listDevices("account-attacker");
    expect(owned.map((d) => d.deviceId)).toContain("device-header");
    expect(stolen).toEqual([]);
  });
});

describe("vault event sync", () => {
  it("accepts events from a registered device and pages them back", async () => {
    const { store, localApp } = makeApp();
    await store.registerDevice(registration("device-sync"));

    const post = await localApp.request("/v1/vault-events", {
      method: "POST",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify(vaultEvents(["evt-1", "evt-2"], "device-sync"))
    });

    expect(post.status).toBe(202);
    expect(await post.json()).toMatchObject({ accepted: 2, duplicates: 0 });

    const get = await localApp.request("/v1/vault-events?since=0", {
      headers: { "X-NEURON-Account": ACCOUNT }
    });
    const body = await get.json();
    expect(body.events.map((e: { eventId: string }) => e.eventId)).toEqual(["evt-1", "evt-2"]);
    expect(body.hasMore).toBe(false);
  });

  it("reports duplicates without moving the cursor", async () => {
    const { store, localApp } = makeApp();
    await store.registerDevice(registration("device-dup"));

    await localApp.request("/v1/vault-events", {
      method: "POST",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify(vaultEvents(["dup-1"], "device-dup"))
    });

    const again = await localApp.request("/v1/vault-events", {
      method: "POST",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify([
        ...vaultEvents(["dup-1"], "device-dup"),
        ...vaultEvents(["dup-2"], "device-dup")
      ])
    });

    expect(await again.json()).toMatchObject({ accepted: 1, duplicates: 1 });
  });

  it("refuses events from a device this account does not own", async () => {
    const { store, localApp } = makeApp();
    await store.registerDevice(registration("device-owned"));

    const response = await localApp.request("/v1/vault-events", {
      method: "POST",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify(vaultEvents(["evt-bad"], "device-not-mine"))
    });

    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("UNKNOWN_DEVICE");
  });

  it("never returns another account's events", async () => {
    const { store, localApp } = makeApp();
    await store.registerDevice(registration("device-a"));
    await store.registerDevice(registration("device-b", "account-other"));

    await localApp.request("/v1/vault-events", {
      method: "POST",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify(vaultEvents(["mine-1"], "device-a"))
    });
    await localApp.request("/v1/vault-events", {
      method: "POST",
      headers: { "X-NEURON-Account": "account-other", "Content-Type": "application/json" },
      body: JSON.stringify(vaultEvents(["theirs-1"], "device-b"))
    });

    const response = await localApp.request("/v1/vault-events?since=0", {
      headers: { "X-NEURON-Account": ACCOUNT }
    });
    const body = await response.json();
    expect(body.events.map((e: { eventId: string }) => e.eventId)).toEqual(["mine-1"]);
  });

  it("rejects an invalid cursor", async () => {
    const { store, localApp } = makeApp();
    const response = await localApp.request("/v1/vault-events?since=-1", {
      headers: { "X-NEURON-Account": ACCOUNT }
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_REQUEST");
  });

  it("rejects a malformed event", async () => {
    const { store, localApp } = makeApp();
    await store.registerDevice(registration("device-malformed"));

    const response = await localApp.request("/v1/vault-events", {
      method: "POST",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify([{ schemaVersion: 1, eventId: "x" }])
    });

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_REQUEST");
  });
});

describe("sync cursor", () => {
  it("stores and returns a cursor", async () => {
    const { store, localApp } = makeApp();
    await store.registerDevice(registration("device-cursor"));

    const put = await localApp.request("/v1/sync-cursor", {
      method: "PUT",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify({
        schemaVersion: 1,
        accountId: ACCOUNT,
        deviceId: "device-cursor",
        lastAcknowledgedCursor: 42
      })
    });
    expect(put.status).toBe(200);

    const get = await localApp.request("/v1/sync-cursor?deviceId=device-cursor", {
      headers: { "X-NEURON-Account": ACCOUNT }
    });
    expect(await get.json()).toMatchObject({ lastAcknowledgedCursor: 42 });
  });

  it("reports zero for a device with no cursor yet", async () => {
    const { store, localApp } = makeApp();
    const response = await localApp.request("/v1/sync-cursor?deviceId=device-unknown", {
      headers: { "X-NEURON-Account": ACCOUNT }
    });
    expect(await response.json()).toMatchObject({ lastAcknowledgedCursor: 0 });
  });

  it("does not let a device walk its cursor backwards", async () => {
    const { store, localApp } = makeApp();
    await store.registerDevice(registration("device-back"));

    await localApp.request("/v1/sync-cursor", {
      method: "PUT",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify({
        schemaVersion: 1,
        accountId: ACCOUNT,
        deviceId: "device-back",
        lastAcknowledgedCursor: 10
      })
    });
    await localApp.request("/v1/sync-cursor", {
      method: "PUT",
      headers: { "X-NEURON-Account": ACCOUNT, "Content-Type": "application/json" },
      body: JSON.stringify({
        schemaVersion: 1,
        accountId: ACCOUNT,
        deviceId: "device-back",
        lastAcknowledgedCursor: 3
      })
    });

    const response = await localApp.request("/v1/sync-cursor?deviceId=device-back", {
      headers: { "X-NEURON-Account": ACCOUNT }
    });
    expect(await response.json()).toMatchObject({ lastAcknowledgedCursor: 10 });
  });
});
