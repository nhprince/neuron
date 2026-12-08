import { Hono } from "hono";
import {
  DEFAULT_SYNC_PAGE_LIMIT,
  MAX_SYNC_PAGE_LIMIT,
  deviceRegistrationSchema,
  syncCursorSchema,
  vaultEventSchema,
  type VaultEventPage
} from "@neuron/contracts";
import { InMemorySyncStore, UnknownDeviceError, type SyncStore } from "@neuron/sync-core";

/**
 * The sync transport.
 *
 * Every route below handles opaque data only: device public keys, which are not
 * secret, and ciphertext the service cannot unwrap. There is no route that
 * accepts, stores, validates or returns a plaintext memory, a source event or a
 * transcript, and none should be added until the trusted-client boundary is
 * built.
 */
export function createApp(store: SyncStore) {
  const app = new Hono();

  const accountFrom = (context: {
    req: { header(name: string): string | undefined };
  }): string | null => {
    const account = context.req.header("x-neuron-account");
    if (!account || account.trim().length === 0) return null;
    return account.trim();
  };

  app.get("/", (context) =>
    context.json({
      name: "NEURON API",
      tagline: "One memory. Every intelligence.",
      status: "foundation"
    })
  );

  app.get("/health", (context) =>
    context.json({
      ok: true,
      service: "neuron-api",
      version: "0.1.0",
      timestamp: new Date().toISOString()
    })
  );

  app.get("/v1/capabilities", (context) =>
    context.json({
      apiVersion: "v1",
      phase: "foundation",
      capabilities: {
        memoryCapture: false,
        memoryRetrieval: false,
        encryptedSync: false,
        providerIntegrations: []
      },
      note: "The sync transport can move opaque ciphertext and device public keys. Device enrollment, key delivery, multi-device conflict resolution and rollback protection are not implemented, so end-to-end encrypted sync is not available."
    })
  );

  app.post("/v1/devices", async (context) => {
    const account = accountFrom(context);
    if (!account)
      return context.json(
        { error: { code: "ACCOUNT_REQUIRED", message: "X-NEURON-Account is required." } },
        400
      );

    const parsed = deviceRegistrationSchema.safeParse(await context.req.json());
    if (!parsed.success) {
      return context.json(
        { error: { code: "INVALID_REQUEST", message: "The device registration is malformed." } },
        400
      );
    }

    // The account in the header is authoritative over any account in the body, so
    // a caller cannot register a device under someone else's account.
    await store.registerDevice({ ...parsed.data, accountId: account });
    return context.json({ schemaVersion: 1, deviceId: parsed.data.deviceId }, 201);
  });

  app.get("/v1/devices", async (context) => {
    const account = accountFrom(context);
    if (!account)
      return context.json(
        { error: { code: "ACCOUNT_REQUIRED", message: "X-NEURON-Account is required." } },
        400
      );

    const devices = await store.listDevices(account);
    return context.json({ schemaVersion: 1, devices });
  });

  app.post("/v1/vault-events", async (context) => {
    const account = accountFrom(context);
    if (!account)
      return context.json(
        { error: { code: "ACCOUNT_REQUIRED", message: "X-NEURON-Account is required." } },
        400
      );

    const body = await context.req.json();
    const events = Array.isArray(body) ? body : [body];
    const parsed = vaultEventSchema.array().safeParse(events);
    if (!parsed.success) {
      return context.json(
        { error: { code: "INVALID_REQUEST", message: "One or more events are malformed." } },
        400
      );
    }

    try {
      const result = await store.appendEvents(account, parsed.data);
      return context.json(result, 202);
    } catch (error) {
      if (error instanceof UnknownDeviceError) {
        return context.json(
          {
            error: {
              code: "UNKNOWN_DEVICE",
              message: "An event names a device this account does not own."
            }
          },
          403
        );
      }
      throw error;
    }
  });

  app.get("/v1/vault-events", async (context) => {
    const account = accountFrom(context);
    if (!account)
      return context.json(
        { error: { code: "ACCOUNT_REQUIRED", message: "X-NEURON-Account is required." } },
        400
      );

    const since = Number.parseInt(context.req.query("since") ?? "0", 10);
    if (!Number.isSafeInteger(since) || since < 0) {
      return context.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "since must be a non-negative integer cursor."
          }
        },
        400
      );
    }

    const requested = Number.parseInt(
      context.req.query("limit") ?? String(DEFAULT_SYNC_PAGE_LIMIT),
      10
    );
    const limit =
      Number.isSafeInteger(requested) && requested > 0
        ? Math.min(requested, MAX_SYNC_PAGE_LIMIT)
        : DEFAULT_SYNC_PAGE_LIMIT;

    const page: VaultEventPage = await store.listEvents(account, since, limit);
    return context.json(page);
  });

  app.get("/v1/sync-cursor", async (context) => {
    const account = accountFrom(context);
    if (!account)
      return context.json(
        { error: { code: "ACCOUNT_REQUIRED", message: "X-NEURON-Account is required." } },
        400
      );

    const deviceId = context.req.query("deviceId");
    if (!deviceId)
      return context.json(
        { error: { code: "INVALID_REQUEST", message: "deviceId is required." } },
        400
      );

    const cursor = await store.getCursor(account, deviceId);
    if (!cursor) return context.json({ schemaVersion: 1, lastAcknowledgedCursor: 0 }, 200);
    return context.json({
      schemaVersion: 1,
      lastAcknowledgedCursor: cursor.lastAcknowledgedCursor
    });
  });

  app.put("/v1/sync-cursor", async (context) => {
    const account = accountFrom(context);
    if (!account)
      return context.json(
        { error: { code: "ACCOUNT_REQUIRED", message: "X-NEURON-Account is required." } },
        400
      );

    const parsed = syncCursorSchema.safeParse(await context.req.json());
    if (!parsed.success) {
      return context.json(
        { error: { code: "INVALID_REQUEST", message: "The sync cursor is malformed." } },
        400
      );
    }

    // The header, not the body, decides which account a cursor belongs to.
    await store.setCursor({ ...parsed.data, accountId: account });
    return context.json({
      schemaVersion: 1,
      lastAcknowledgedCursor: parsed.data.lastAcknowledgedCursor
    });
  });

  app.notFound((context) =>
    context.json(
      {
        error: {
          code: "NOT_FOUND",
          message: "The requested API route does not exist."
        }
      },
      404
    )
  );

  app.onError((error, context) => {
    // Do not log request bodies, memory content, credentials, or headers here.
    console.error("Unhandled API error", {
      name: error.name
    });

    return context.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred."
        }
      },
      500
    );
  });

  return app;
}

export const app = createApp(new InMemorySyncStore());
export type AppType = typeof app;
