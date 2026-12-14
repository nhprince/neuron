import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import type { BetterAuth } from "./auth.js";

function canonicalSignedQuery(url: URL): string | null {
  const params = url.searchParams;
  const signedKeys = new Set(["sig", "ba_param", ...params.getAll("ba_param")]);
  return new URLSearchParams([...params].filter(([key]) => signedKeys.has(key))).toString();
}

function httpsUrl(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("https:") ? value : null;
}

/** Return only safe, session-authorized details needed to render an OAuth consent page. */
export async function oauthConsentDetails(auth: BetterAuth, request: Request): Promise<Response> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });

  const url = new URL(request.url);
  const oauthQuery = canonicalSignedQuery(url);
  if (!oauthQuery) return Response.json({ error: "INVALID_OAUTH_QUERY" }, { status: 400 });
  const { secret, secretConfig } = await auth.$context;
  const verificationSecret = typeof secretConfig === "string" ? secretConfig : secret;
  if (!(await verifyOAuthQueryParams(oauthQuery, verificationSecret))) {
    return Response.json({ error: "INVALID_OAUTH_QUERY" }, { status: 400 });
  }

  const params = new URLSearchParams(oauthQuery);
  const clientId = params.get("client_id");
  if (!clientId) return Response.json({ error: "INVALID_OAUTH_QUERY" }, { status: 400 });
  const client = await auth.api.getOAuthClientPublic({
    query: { client_id: clientId },
    headers: request.headers
  });
  return Response.json({
    schemaVersion: 1,
    oauthQuery,
    client: {
      id: clientId,
      name: typeof client.client_name === "string" ? client.client_name : "MCP client",
      logoUri: httpsUrl(client.logo_uri),
      clientUri: httpsUrl(client.client_uri)
    },
    scope: params.get("scope") ?? "",
    redirectUri: params.get("redirect_uri") ?? ""
  });
}
