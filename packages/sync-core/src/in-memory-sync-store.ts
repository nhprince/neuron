import type {
  DeviceRegistration,
  DeviceRevocation,
  SyncCursor,
  VaultEvent
} from "@neuron/contracts";
import { UnknownDeviceError, type AppendEventsResult, type SyncStore } from "./port.js";

/**
 * An in-memory SyncStore.
 *
 * This is the development adapter, in the same spirit as the preview repository
 * in the web app: it lets the transport, its routes and their tests run before
 * any PostgreSQL adapter exists, and it is what the API currently wires up. It
 * is not persistent and must never hold real user data.
 *
 * It enforces the two properties the real adapter must also enforce, because
 * they are the transport's actual guarantees: idempotency by (accountId,
 * eventId), and rejection of events from devices that account does not own.
 */
export class InMemorySyncStore implements SyncStore {
  private readonly devices = new Map<string, DeviceRegistration & { revoked: boolean }>();
  private readonly eventsByAccount = new Map<string, (VaultEvent & { cursor: number })[]>();
  private readonly cursors = new Map<string, SyncCursor>();
  private nextCursor = 1;

  private accountKey(accountId: string, id: string): string {
    return JSON.stringify([accountId, id]);
  }

  async registerDevice(registration: DeviceRegistration): Promise<void> {
    const key = this.accountKey(registration.accountId, registration.deviceId);
    const existing = this.devices.get(key);
    // Re-registering an already-revoked device must not silently revive it.
    if (existing?.revoked) return;

    this.devices.set(key, { ...registration, revoked: false });
  }

  async listDevices(accountId: string): Promise<DeviceRegistration[]> {
    const result: DeviceRegistration[] = [];
    for (const device of this.devices.values()) {
      if (device.accountId === accountId && !device.revoked) {
        const { revoked, ...rest } = device;
        void revoked;
        result.push(rest);
      }
    }
    return result.sort((a, b) => a.deviceId.localeCompare(b.deviceId));
  }

  async revokeDevice(revocation: DeviceRevocation): Promise<void> {
    const key = this.accountKey(revocation.accountId, revocation.deviceId);
    const device = this.devices.get(key);
    if (!device) return;
    this.devices.set(key, { ...device, revoked: true });
  }

  async appendEvents(accountId: string, events: VaultEvent[]): Promise<AppendEventsResult> {
    const existing = this.eventsByAccount.get(accountId) ?? [];

    for (const event of events) {
      const device = this.devices.get(this.accountKey(accountId, event.deviceId));
      if (!device || device.revoked) {
        throw new UnknownDeviceError(accountId, event.deviceId);
      }
    }

    // Check the whole batch before writing any of it, so a batch containing one
    // unauthorized event leaves the account untouched rather than half-written.
    const alreadyPresent = new Set(existing.map((stored) => stored.eventId));
    const seenInBatch = new Set<string>();
    const toWrite: VaultEvent[] = [];

    for (const event of events) {
      if (alreadyPresent.has(event.eventId) || seenInBatch.has(event.eventId)) continue;
      seenInBatch.add(event.eventId);
      toWrite.push(event);
    }

    const duplicates = events.length - toWrite.length;
    for (const event of toWrite) {
      existing.push({ ...event, cursor: this.nextCursor++ });
    }
    this.eventsByAccount.set(accountId, existing);

    return { schemaVersion: 1, accepted: toWrite.length, duplicates };
  }

  async listEvents(accountId: string, since: number, limit: number) {
    const all = this.eventsByAccount.get(accountId) ?? [];
    const matching = all
      .filter((event) => event.cursor > since)
      .sort((a, b) => a.cursor - b.cursor);

    const page = matching.slice(0, limit);
    const lastCursor = page.length > 0 ? (page[page.length - 1]?.cursor ?? since) : since;

    return {
      schemaVersion: 1 as const,
      events: page.map((event) => {
        const { cursor, ...rest } = event;
        void cursor;
        return rest;
      }),
      nextCursor: lastCursor,
      hasMore: matching.length > page.length
    };
  }

  async getCursor(accountId: string, deviceId: string): Promise<SyncCursor | null> {
    return this.cursors.get(this.accountKey(accountId, deviceId)) ?? null;
  }

  async setCursor(cursor: SyncCursor): Promise<void> {
    const key = this.accountKey(cursor.accountId, cursor.deviceId);
    const existing = this.cursors.get(key);
    // A device may not walk its cursor backwards, or it could re-read and
    // re-apply a deletion it had already acknowledged.
    if (existing && existing.lastAcknowledgedCursor > cursor.lastAcknowledgedCursor) return;
    this.cursors.set(key, cursor);
  }
}
