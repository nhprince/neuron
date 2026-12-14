import {
  connectorRegistrationSchema,
  type ConnectorRegistration,
  type ConnectorScope
} from "@neuron/contracts";
import { and, desc, eq, gt, isNull, or } from "drizzle-orm";
import type { CloudDatabase } from "./ingestion.js";
import { accounts, connectorCredentials, connectors } from "./schema.js";

export interface ConnectorRegistrationResult {
  connector: typeof connectors.$inferSelect;
  credential: {
    id: string;
    scopes: ConnectorScope[];
    expiresAt: Date | null;
  };
}

export interface AuthenticatedConnector {
  accountId: string;
  connectorId: string;
  credentialId: string;
  providerId: string;
  surface: string;
  installationId: string;
  adapterVersion: string;
  scopes: ConnectorScope[];
}

export interface ConnectorServiceOptions {
  idFactory(kind: "connector" | "connector_credential"): string;
  clock(): Date;
}

export class ConnectorService {
  constructor(
    private readonly db: CloudDatabase,
    private readonly options: ConnectorServiceOptions
  ) {}

  async ensureAccount(accountId: string): Promise<void> {
    await this.db.insert(accounts).values({ id: accountId }).onConflictDoNothing();
  }

  async ensureMcpConnector(accountId: string, oauthClientId: string) {
    const now = this.options.clock();
    await this.ensureAccount(accountId);
    await this.db
      .insert(connectors)
      .values({
        id: this.options.idFactory("connector"),
        accountId,
        providerId: "mcp",
        surface: "remote",
        installationId: oauthClientId,
        adapterVersion: "mcp-2026-07-28",
        captureCapability: "tool_based",
        retrievalCapability: "tool_based",
        capabilitiesVerifiedAt: now,
        status: "active",
        createdAt: now,
        updatedAt: now
      })
      .onConflictDoNothing();
    const rows = await this.db
      .select()
      .from(connectors)
      .where(
        and(
          eq(connectors.accountId, accountId),
          eq(connectors.providerId, "mcp"),
          eq(connectors.surface, "remote"),
          eq(connectors.installationId, oauthClientId)
        )
      )
      .limit(1);
    const connector = rows[0];
    if (!connector || connector.status !== "active") return null;
    return connector;
  }

  async register(
    accountId: string,
    input: ConnectorRegistration,
    secretHash: string
  ): Promise<ConnectorRegistrationResult> {
    const registration = connectorRegistrationSchema.parse(input);
    const now = this.options.clock();
    await this.ensureAccount(accountId);

    return this.db.transaction(async (tx) => {
      const rows = await tx
        .insert(connectors)
        .values({
          id: this.options.idFactory("connector"),
          accountId,
          providerId: registration.providerId,
          surface: registration.surface,
          installationId: registration.installationId,
          adapterVersion: registration.adapterVersion,
          status: "active",
          createdAt: now,
          updatedAt: now
        })
        .onConflictDoUpdate({
          target: [
            connectors.accountId,
            connectors.providerId,
            connectors.surface,
            connectors.installationId
          ],
          set: {
            adapterVersion: registration.adapterVersion,
            status: "active",
            revokedAt: null,
            updatedAt: now
          }
        })
        .returning();
      const connector = rows[0];
      if (!connector) throw new Error("Connector registration failed");

      const credentialId = this.options.idFactory("connector_credential");
      await tx.insert(connectorCredentials).values({
        id: credentialId,
        accountId,
        connectorId: connector.id,
        secretHash,
        scopes: registration.scopes,
        createdAt: now
      });

      return {
        connector,
        credential: {
          id: credentialId,
          scopes: registration.scopes,
          expiresAt: null
        }
      };
    });
  }

  list(accountId: string) {
    return this.db
      .select({
        id: connectors.id,
        providerId: connectors.providerId,
        surface: connectors.surface,
        installationId: connectors.installationId,
        adapterVersion: connectors.adapterVersion,
        captureCapability: connectors.captureCapability,
        retrievalCapability: connectors.retrievalCapability,
        status: connectors.status,
        capabilitiesVerifiedAt: connectors.capabilitiesVerifiedAt,
        lastSeenAt: connectors.lastSeenAt,
        createdAt: connectors.createdAt,
        updatedAt: connectors.updatedAt
      })
      .from(connectors)
      .where(eq(connectors.accountId, accountId))
      .orderBy(desc(connectors.createdAt));
  }

  async revoke(accountId: string, connectorId: string): Promise<boolean> {
    const now = this.options.clock();
    return this.db.transaction(async (tx) => {
      const revoked = await tx
        .update(connectors)
        .set({ status: "revoked", revokedAt: now, updatedAt: now })
        .where(and(eq(connectors.accountId, accountId), eq(connectors.id, connectorId)))
        .returning({ id: connectors.id });
      if (revoked.length === 0) return false;

      await tx
        .update(connectorCredentials)
        .set({ revokedAt: now })
        .where(
          and(
            eq(connectorCredentials.accountId, accountId),
            eq(connectorCredentials.connectorId, connectorId),
            isNull(connectorCredentials.revokedAt)
          )
        );
      return true;
    });
  }

  async authenticate(
    secretHash: string,
    requiredScope: ConnectorScope | ConnectorScope[]
  ): Promise<AuthenticatedConnector | null> {
    const now = this.options.clock();
    const rows = await this.db
      .select({
        accountId: connectorCredentials.accountId,
        connectorId: connectorCredentials.connectorId,
        credentialId: connectorCredentials.id,
        scopes: connectorCredentials.scopes,
        expiresAt: connectorCredentials.expiresAt,
        status: connectors.status,
        providerId: connectors.providerId,
        surface: connectors.surface,
        installationId: connectors.installationId,
        adapterVersion: connectors.adapterVersion
      })
      .from(connectorCredentials)
      .innerJoin(
        connectors,
        and(
          eq(connectorCredentials.accountId, connectors.accountId),
          eq(connectorCredentials.connectorId, connectors.id)
        )
      )
      .where(
        and(
          eq(connectorCredentials.secretHash, secretHash),
          isNull(connectorCredentials.revokedAt),
          or(isNull(connectorCredentials.expiresAt), gt(connectorCredentials.expiresAt, now))
        )
      )
      .limit(1);

    const credential = rows[0];
    const requiredScopes = Array.isArray(requiredScope) ? requiredScope : [requiredScope];
    const grantedScopes = credential?.scopes ?? [];
    if (
      !credential ||
      credential.status !== "active" ||
      !requiredScopes.every((scope) => grantedScopes.includes(scope))
    ) {
      return null;
    }

    await this.db
      .update(connectorCredentials)
      .set({ lastUsedAt: now })
      .where(
        and(
          eq(connectorCredentials.accountId, credential.accountId),
          eq(connectorCredentials.id, credential.credentialId)
        )
      );

    return {
      accountId: credential.accountId,
      connectorId: credential.connectorId,
      credentialId: credential.credentialId,
      providerId: credential.providerId,
      surface: credential.surface,
      installationId: credential.installationId,
      adapterVersion: credential.adapterVersion,
      scopes: credential.scopes
    };
  }
}
