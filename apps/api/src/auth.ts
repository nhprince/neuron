import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";
import type { Kysely } from "kysely";
import { Pool } from "pg";

export interface BetterAuthOptions {
  database: Pool | { db: Kysely<unknown>; type: "postgres" };
  secret: string;
  baseURL: string;
  trustedOrigins?: string[];
  disableSignUp?: boolean;
  mcpResource?: string;
}

/** Dashboard authentication. Connector bearer credentials are handled separately. */
export function createBetterAuth(options: BetterAuthOptions) {
  return betterAuth({
    database: options.database,
    secret: options.secret,
    baseURL: options.baseURL,
    trustedOrigins: options.trustedOrigins ?? [options.baseURL],
    disabledPaths: options.mcpResource ? ["/token"] : [],
    plugins: options.mcpResource
      ? [
          jwt({ disableSettingJwtHeader: true }),
          mcp({
            loginPage: "/sign-in",
            consentPage: "/consent",
            resource: options.mcpResource,
            scopes: ["openid", "profile", "offline_access", "mcp:read", "mcp:write"],
            allowDynamicClientRegistration: true,
            allowUnauthenticatedClientRegistration: true,
            clientRegistrationDefaultApplicationType: "infer",
            clientRegistrationDefaultScopes: ["openid", "profile", "mcp:read", "mcp:write"]
          }),
          cimd({
            fetchClientMetadataResource,
            metadataProfile: "mcp-2026-07-28"
          })
        ]
      : [],
    emailAndPassword: {
      enabled: true,
      disableSignUp: options.disableSignUp ?? false
    }
  });
}

export type BetterAuth = ReturnType<typeof createBetterAuth>;

export function createProductionAuth() {
  const connectionString = requiredEnvironment("DATABASE_URL");
  const baseURL = requiredEnvironment("BETTER_AUTH_URL");
  const pool = new Pool({ connectionString });
  const trustedOrigins = process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",").map((origin) =>
    origin.trim()
  );
  const auth = createBetterAuth({
    database: pool,
    secret: requiredEnvironment("BETTER_AUTH_SECRET"),
    baseURL,
    mcpResource: `${baseURL}/mcp`,
    ...(trustedOrigins ? { trustedOrigins } : {}),
    disableSignUp: process.env.AUTH_DISABLE_SIGN_UP === "true"
  });
  return { auth, pool, mcpResource: `${baseURL}/mcp` };
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
