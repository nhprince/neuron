import {
  bigint,
  bigserial,
  customType,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";

const binary = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType() {
    return "bytea";
  }
});

/**
 * Application-owned account identity.
 *
 * Authentication-provider tables are intentionally separate. The account ID
 * is an opaque identifier used by all NEURON-owned data.
 */
export const accounts = pgTable("accounts", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

/**
 * Device public keys are not secret. Private keys and plaintext vault keys
 * must never be written to this table.
 */
export const devices = pgTable(
  "devices",
  {
    id: text("id").notNull(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    label: text("label"),
    publicKey: binary("public_key").notNull(),
    keyAgreementVersion: smallint("key_agreement_version").notNull(),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true })
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    accountLookup: index("devices_account_id_idx").on(table.accountId)
  })
);

/**
 * A vault-key envelope is encrypted for a specific recipient device.
 * The server may store and deliver this ciphertext but cannot unwrap it.
 */
export const vaultKeyEnvelopes = pgTable(
  "vault_key_envelopes",
  {
    id: text("id").notNull(),
    accountId: text("account_id").notNull(),
    recipientDeviceId: text("recipient_device_id").notNull(),
    keyEpoch: integer("key_epoch").notNull(),
    envelopeVersion: smallint("envelope_version").notNull(),
    ciphertext: binary("ciphertext").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    recipientDeviceFk: foreignKey({
      name: "vault_key_envelopes_device_fk",
      columns: [table.accountId, table.recipientDeviceId],
      foreignColumns: [devices.accountId, devices.id]
    }),
    recipientDeviceLookup: index("vault_key_envelopes_device_idx").on(
      table.accountId,
      table.recipientDeviceId
    ),
    uniqueEpoch: uniqueIndex("vault_key_envelopes_epoch_uidx").on(
      table.accountId,
      table.recipientDeviceId,
      table.keyEpoch
    )
  })
);

/**
 * Append-only encrypted sync log.
 *
 * The event payload contains the operation, record identifiers, versions and
 * encrypted memory data. The server only sees the opaque ciphertext, device
 * identity, account ownership and the monotonic cursor needed for sync.
 */
export const vaultEvents = pgTable(
  "vault_events",
  {
    cursor: bigserial("cursor", { mode: "number" }).primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    eventId: text("event_id").notNull(),
    deviceId: text("device_id").notNull(),
    envelopeVersion: smallint("envelope_version").notNull(),
    ciphertext: binary("ciphertext").notNull(),
    ciphertextBytes: integer("ciphertext_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    idempotency: uniqueIndex("vault_events_idempotency_uidx").on(
      table.accountId,
      table.eventId
    ),
    accountCursor: index("vault_events_account_cursor_idx").on(
      table.accountId,
      table.cursor
    ),
    deviceFk: foreignKey({
      name: "vault_events_device_fk",
      columns: [table.accountId, table.deviceId],
      foreignColumns: [devices.accountId, devices.id]
    }),
    deviceLookup: index("vault_events_device_idx").on(table.accountId, table.deviceId)
  })
);

/**
 * Encrypted attachments/source archives live in S3-compatible object storage.
 * The object key is random and contains no user or project names.
 */
export const encryptedBlobs = pgTable(
  "encrypted_blobs",
  {
    id: text("id").notNull(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    objectKey: text("object_key").notNull(),
    envelopeVersion: smallint("envelope_version").notNull(),
    ciphertextBytes: integer("ciphertext_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.id] }),
    objectKeyUnique: uniqueIndex("encrypted_blobs_object_key_uidx").on(table.objectKey),
    accountLookup: index("encrypted_blobs_account_id_idx").on(table.accountId)
  })
);

/** Per-device sync checkpoint. The client stores its cursor locally as well. */
export const syncCursors = pgTable(
  "sync_cursors",
  {
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    deviceId: text("device_id").notNull(),
    lastAcknowledgedCursor: bigint("last_acknowledged_cursor", { mode: "number" }).notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.accountId, table.deviceId] }),
    deviceFk: foreignKey({
      name: "sync_cursors_device_fk",
      columns: [table.accountId, table.deviceId],
      foreignColumns: [devices.accountId, devices.id]
    })
  })
);

export type AccountRow = typeof accounts.$inferSelect;
export type DeviceRow = typeof devices.$inferSelect;
export type VaultEventRow = typeof vaultEvents.$inferSelect;
export type EncryptedBlobRow = typeof encryptedBlobs.$inferSelect;
