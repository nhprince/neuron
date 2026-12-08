import { z } from "zod";

/**
 * Contracts for the ciphertext-only sync transport.
 *
 * Everything the service actually handles is opaque: device public keys, which
 * are not secret, and ciphertext it cannot unwrap. There is deliberately no
 * schema here for a plaintext memory, a source event body, a transcript or a
 * key. If a request ever needs one of those to be validated, the request is in
 * the wrong place.
 */

/** Ceiling on a single stored event, so one caller cannot post a huge blob. */
export const MAX_CIPHERTEXT_BYTES = 1_048_576; // 1 MiB

export const MAX_SYNC_PAGE_LIMIT = 500;
export const DEFAULT_SYNC_PAGE_LIMIT = 100;

/** Base64 of the device's public key. Stored as text; the service never uses it. */
export const publicKeySchema = z
  .string()
  .min(1)
  .max(4096)
  .refine((value) => /^[A-Za-z0-9+/]+={0,2}$/.test(value), "publicKey must be standard base64");

/** Base64 of an opaque ciphertext payload. */
export const ciphertextSchema = z
  .string()
  .min(1)
  .max((MAX_CIPHERTEXT_BYTES / 3) * 4 + 8)
  .refine((value) => /^[A-Za-z0-9+/]+={0,2}$/.test(value), "ciphertext must be standard base64");

export const opaqueIdSchema = z
  .string()
  .min(1)
  .max(256)
  .refine((value) => value.trim().length > 0, "identifier cannot be blank");

export const deviceRegistrationSchema = z.object({
  schemaVersion: z.literal(1),
  accountId: opaqueIdSchema,
  deviceId: opaqueIdSchema,
  label: z.string().min(1).max(200).optional(),
  publicKey: publicKeySchema,
  keyAgreementVersion: z.number().int().positive().max(65535)
});

export const vaultEventSchema = z.object({
  schemaVersion: z.literal(1),
  eventId: opaqueIdSchema,
  deviceId: opaqueIdSchema,
  envelopeVersion: z.number().int().positive().max(65535),
  ciphertext: ciphertextSchema,
  ciphertextBytes: z.number().int().positive().max(MAX_CIPHERTEXT_BYTES)
});

export const syncCursorSchema = z.object({
  schemaVersion: z.literal(1),
  accountId: opaqueIdSchema,
  deviceId: opaqueIdSchema,
  lastAcknowledgedCursor: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
});

export const deviceRevocationSchema = z.object({
  schemaVersion: z.literal(1),
  accountId: opaqueIdSchema,
  deviceId: opaqueIdSchema,
  revokedAt: z.string().datetime({ offset: true })
});

export type DeviceRegistration = z.infer<typeof deviceRegistrationSchema>;
export type VaultEvent = z.infer<typeof vaultEventSchema>;
export type SyncCursor = z.infer<typeof syncCursorSchema>;
export type DeviceRevocation = z.infer<typeof deviceRevocationSchema>;

export interface VaultEventPage {
  schemaVersion: 1;
  events: VaultEvent[];
  /** Highest cursor in this page, or the cursor requested when the page is empty. */
  nextCursor: number;
  /** True when more events exist beyond this page. */
  hasMore: boolean;
}
