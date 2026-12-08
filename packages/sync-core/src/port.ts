import type {
  DeviceRegistration,
  DeviceRevocation,
  SyncCursor,
  VaultEvent,
  VaultEventPage
} from "@neuron/contracts";

/**
 * The sync transport port.
 *
 * The service is authorised to store opaque ciphertext, device public keys and
 * cursors, and to answer questions about them. It is not authorised to read,
 * parse, validate semantics or decrypt anything it stores, so this interface has
 * no operation that takes or returns a plaintext memory.
 */
export interface SyncStore {
  /** Records a device's public key. Re-registering the same device is accepted. */
  registerDevice(registration: DeviceRegistration): Promise<void>;

  /** Returns every non-revoked device registered under an account. */
  listDevices(accountId: string): Promise<DeviceRegistration[]>;

  /** Marks a device revoked. Unknown devices are accepted as a no-op. */
  revokeDevice(revocation: DeviceRevocation): Promise<void>;

  /**
   * Appends ciphertext events for an account.
   *
   * Must be idempotent by (accountId, eventId): an event that has already been
   * stored is reported as a duplicate rather than written again, and no cursor
   * moves for it. Returns how many events were newly accepted and how many were
   * duplicates.
   *
   * Must reject events whose deviceId is not a registered, non-revoked device of
   * that account. That is the service boundary's only real check, and it is what
   * stops one account appending to another.
   */
  appendEvents(accountId: string, events: VaultEvent[]): Promise<AppendEventsResult>;

  /** Returns events with a cursor strictly greater than `since`, oldest first. */
  listEvents(accountId: string, since: number, limit: number): Promise<VaultEventPage>;

  getCursor(accountId: string, deviceId: string): Promise<SyncCursor | null>;

  /** Records where a device has read to. Should not move backwards. */
  setCursor(cursor: SyncCursor): Promise<void>;
}

export interface AppendEventsResult {
  schemaVersion: 1;
  /** Events written for the first time. */
  accepted: number;
  /** Events already present; ignored, and they consume no cursor. */
  duplicates: number;
}

export class UnknownDeviceError extends Error {
  constructor(
    readonly accountId: string,
    readonly deviceId: string
  ) {
    super(`Device "${deviceId}" is not registered under this account.`);
    this.name = "UnknownDeviceError";
  }
}
