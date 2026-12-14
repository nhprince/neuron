export interface OAuthClientDetails {
  oauthQuery: string;
  client: { id: string; name: string };
  scope: string;
  redirectUri: string;
}

/** Read either redirect form used by Better Auth's continue/consent endpoints. */
export async function readOAuthRedirect(response: Response): Promise<string | null> {
  const location = response.headers.get("location");
  if (location) return location;
  const body = (await response.json().catch(() => null)) as {
    url?: string;
    redirect_uri?: string;
    redirectUrl?: string;
    redirectURI?: string;
  } | null;
  return body?.url ?? body?.redirect_uri ?? body?.redirectUrl ?? body?.redirectURI ?? null;
}

export function redirectDisplay(value: string): string {
  try {
    const url = new URL(value, window.location.origin);
    return url.host || value;
  } catch {
    return value;
  }
}
