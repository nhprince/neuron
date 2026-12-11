import { betterAuth } from "better-auth";
import type { Kysely } from "kysely";
import { Pool } from "pg";

export interface BetterAuthOptions {
  database: Pool | { db: Kysely<unknown>; type: "postgres" };
  secret: string;
  baseURL: string;
  trustedOrigins?: string[];
  disableSignUp?: boolean;
}

/** Dashboard authentication. Connector bearer credentials are handled separately. */
export function createBetterAuth(options: BetterAuthOptions) {
  return betterAuth({
    database: options.database,
    secret: options.secret,
    baseURL: options.baseURL,
    trustedOrigins: options.trustedOrigins ?? [options.baseURL],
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
    ...(trustedOrigins ? { trustedOrigins } : {}),
    disableSignUp: process.env.AUTH_DISABLE_SIGN_UP === "true"
  });
  return { auth, pool };
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
