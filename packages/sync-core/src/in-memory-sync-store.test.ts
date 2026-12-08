import { describe, expect, it } from "vitest";
import type { DeviceRegistration, SyncCursor, VaultEvent } from "@neuron/contracts";
import { InMemorySyncStore } from "./in-memory-sync-store";
import { UnknownDeviceError } from "./port";

function device(
  deviceId: string,
  accountId = "account-1",
  overrides: Partial<DeviceRegistration> = {}
): DeviceRegistration {
  return {
    schemaVersion: 1,
    accountId,
    deviceId,
    label: `Device ${deviceId}`,
    publicKey: "cHVibGljLWtlec==",
    keyAgreementVersion: 1,
    ...overrides
  };
}

function event(eventId: string, deviceId: string, overrides: Partial<VaultEvent> = {}): VaultEvent {
  return {
    schemaVersion: 1,
    eventId,
    deviceId,
    envelopeVersion: 1,
    ciphertext: "Y2lwaGVydGV4dA==",
    ciphertextBytes: 11,
    ...overrides
  };
}

function seededStore() {
  const store = new InMemorySyncStore();
  return store;
}

describe("InMemorySyncStore devices", () => {
  it("registers and lists the devices of an account", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a"));
    await store.registerDevice(device("device-b"));

    const listed = await store.listDevices("account-1");
    expect(listed.map((item) => item.deviceId)).toEqual(["device-a", "device-b"]);
  });

  it("does not list another account's devices", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a", "account-1"));
    await store.registerDevice(device("device-b", "account-2"));

    expect((await store.listDevices("account-1")).map((d) => d.deviceId)).toEqual(["device-a"]);
  });

  it("excludes revoked devices from listings", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a"));
    await store.registerDevice(device("device-b"));
    await store.revokeDevice({
      schemaVersion: 1,
      accountId: "account-1",
      deviceId: "device-a",
      revokedAt: "2026-12-08T00:00:00.000Z"
    });

    expect((await store.listDevices("account-1")).map((d) => d.deviceId)).toEqual(["device-b"]);
  });

  it("does not revive a revoked device when it re-registers", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a"));
    await store.revokeDevice({
      schemaVersion: 1,
      accountId: "account-1",
      deviceId: "device-a",
      revokedAt: "2026-12-08T00:00:00.000Z"
    });
    await store.registerDevice(device("device-a"));

    expect(await store.listDevices("account-1")).toEqual([]);
  });
});

describe("InMemorySyncStore appendEvents", () => {
  it("assigns a monotonic cursor and reports what it accepted", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a"));

    const result = await store.appendEvents("account-1", [
      event("event-1", "device-a"),
      event("event-2", "device-a")
    ]);

    expect(result).toEqual({ schemaVersion: 1, accepted: 2, duplicates: 0 });
    const page = await store.listEvents("account-1", 0, 10);
    expect(page.events.map((item) => item.eventId)).toEqual(["event-1", "event-2"]);
    // The cursor is transport bookkeeping, not part of the stored event.
    expect(page.events.every((item) => !("cursor" in item))).toBe(true);
  });

  it("is idempotent by eventId and consumes no cursor for a duplicate", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a"));
    await store.appendEvents("account-1", [event("event-1", "device-a")]);

    const second = await store.appendEvents("account-1", [
      event("event-1", "device-a"),
      event("event-2", "device-a")
    ]);

    expect(second).toEqual({ schemaVersion: 1, accepted: 1, duplicates: 1 });
    const page = await store.listEvents("account-1", 0, 10);
    expect(page.events).toHaveLength(2);
    expect(page.events.map((item) => item.eventId)).toEqual(["event-1", "event-2"]);
  });

  it("rejects events from a device this account does not own", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a", "account-1"));

    await expect(
      store.appendEvents("account-1", [event("event-1", "device-from-elsewhere")])
    ).rejects.toBeInstanceOf(UnknownDeviceError);
  });

  it("leaves the account untouched when any event in a batch is unauthorized", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a", "account-1"));
    await store.registerDevice(device("device-b", "account-1"));
    await store.appendEvents("account-1", [event("event-ok", "device-b")]);

    await expect(
      store.appendEvents("account-1", [
        event("event-fine", "device-a"),
        event("event-bad", "device-not-registered")
      ])
    ).rejects.toBeInstanceOf(UnknownDeviceError);

    const page = await store.listEvents("account-1", 0, 10);
    expect(page.events.map((item) => item.eventId)).toEqual(["event-ok"]);
  });

  it("rejects events from a revoked device", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a"));
    await store.revokeDevice({
      schemaVersion: 1,
      accountId: "account-1",
      deviceId: "device-a",
      revokedAt: "2026-12-08T00:00:00.000Z"
    });

    await expect(
      store.appendEvents("account-1", [event("event-1", "device-a")])
    ).rejects.toBeInstanceOf(UnknownDeviceError);
  });
});

describe("InMemorySyncStore listEvents", () => {
  it("returns only events after the requested cursor, oldest first", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a"));
    await store.appendEvents("account-1", [
      event("event-1", "device-a"),
      event("event-2", "device-a"),
      event("event-3", "device-a")
    ]);

    const page = await store.listEvents("account-1", 1, 10);

    expect(page.events.map((item) => item.eventId)).toEqual(["event-2", "event-3"]);
    expect(page.nextCursor).toBe(3);
    expect(page.hasMore).toBe(false);
  });

  it("paginates and reports when more remain", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a"));
    await store.appendEvents("account-1", [
      event("event-1", "device-a"),
      event("event-2", "device-a"),
      event("event-3", "device-a")
    ]);

    const first = await store.listEvents("account-1", 0, 2);
    expect(first.events.map((item) => item.eventId)).toEqual(["event-1", "event-2"]);
    expect(first.hasMore).toBe(true);
    expect(first.nextCursor).toBe(2);

    const second = await store.listEvents("account-1", first.nextCursor, 2);
    expect(second.events.map((item) => item.eventId)).toEqual(["event-3"]);
    expect(second.hasMore).toBe(false);
  });

  it("returns an empty page for an account with nothing stored", async () => {
    const store = seededStore();
    const page = await store.listEvents("account-unknown", 0, 10);

    expect(page.events).toEqual([]);
    expect(page.hasMore).toBe(false);
  });

  it("never returns another account's events", async () => {
    const store = seededStore();
    await store.registerDevice(device("device-a", "account-1"));
    await store.registerDevice(device("device-b", "account-2"));
    await store.appendEvents("account-1", [event("event-1", "device-a")]);
    await store.appendEvents("account-2", [event("event-2", "device-b")]);

    const page = await store.listEvents("account-1", 0, 10);
    expect(page.events.map((item) => item.eventId)).toEqual(["event-1"]);
  });
});

describe("InMemorySyncStore cursors", () => {
  function cursor(last: number): SyncCursor {
    return {
      schemaVersion: 1,
      accountId: "account-1",
      deviceId: "device-a",
      lastAcknowledgedCursor: last
    };
  }

  it("stores and returns a device's cursor", async () => {
    const store = seededStore();
    await store.setCursor(cursor(7));

    expect(await store.getCursor("account-1", "device-a")).toEqual(cursor(7));
  });

  it("does not let a device walk its cursor backwards", async () => {
    const store = seededStore();
    await store.setCursor(cursor(10));

    await store.setCursor(cursor(3));

    expect((await store.getCursor("account-1", "device-a"))?.lastAcknowledgedCursor).toBe(10);
  });
});
