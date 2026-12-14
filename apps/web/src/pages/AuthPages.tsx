import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { readOAuthRedirect, redirectDisplay, type OAuthClientDetails } from "../oauth";

function AuthLayout({
  title,
  description,
  children
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            N
          </span>
          <span>NEURON</span>
        </div>
        <p className="eyebrow">SECURE CONNECTION</p>
        <h1 id="auth-title">{title}</h1>
        <p className="auth-description">{description}</p>
        {children}
      </section>
    </main>
  );
}

export function SignInPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      if (!response.ok) throw new Error("Email or password is incorrect.");

      const oauthQuery = window.location.search.slice(1);
      if (!oauthQuery) {
        window.location.assign("/app");
        return;
      }
      const continuation = await fetch("/api/auth/oauth2/continue", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ oauth_query: oauthQuery })
      });
      if (!continuation.ok) throw new Error("This sign-in link is invalid or has expired.");
      const redirect = await readOAuthRedirect(continuation);
      window.location.assign(redirect ?? "/app");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed. Please try again.");
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Sign in to NEURON"
      description="Continue to your memory workspace and finish connecting your assistant."
    >
      <form className="auth-form" onSubmit={signIn}>
        <label>
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label>
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="button button-primary" type="submit" disabled={pending}>
          {pending ? "Signing in…" : "Sign in and continue"}
        </button>
      </form>
    </AuthLayout>
  );
}

export function ConsentPage() {
  const [details, setDetails] = useState<OAuthClientDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    async function load() {
      const response = await fetch(`/v1/oauth/consent${window.location.search}`, {
        credentials: "include"
      });
      if (response.status === 401) {
        window.location.assign(`/sign-in${window.location.search}`);
        return;
      }
      if (!response.ok) {
        setError("This authorization link is invalid or has expired.");
        return;
      }
      setDetails((await response.json()) as OAuthClientDetails);
    }
    void load().catch(() => setError("The authorization details could not be loaded."));
  }, []);

  async function decide(accept: boolean) {
    if (!details) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/oauth2/consent", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          accept,
          scope: details.scope,
          oauth_query: details.oauthQuery
        })
      });
      if (!response.ok) throw new Error("The authorization decision could not be saved.");
      const redirect = await readOAuthRedirect(response);
      window.location.assign(redirect ?? "/app");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The authorization failed.");
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title={details ? `Connect ${details.client.name}` : "Authorize connection"}
      description="Choose whether this assistant can access your NEURON memory within the permissions below."
    >
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      {details ? (
        <div className="auth-consent">
          <dl className="auth-details">
            <div>
              <dt>Assistant</dt>
              <dd>{details.client.name}</dd>
            </div>
            <div>
              <dt>Response goes to</dt>
              <dd>{redirectDisplay(details.redirectUri)}</dd>
            </div>
            <div>
              <dt>Requested permissions</dt>
              <dd>
                <ul className="auth-scope-list">
                  {details.scope
                    .split(/\s+/)
                    .filter(Boolean)
                    .map((scope) => (
                      <li key={scope}>{scope}</li>
                    ))}
                </ul>
              </dd>
            </div>
          </dl>
          <p className="auth-note">
            NEURON will only provide memory within these scopes. You can revoke the connector later.
          </p>
          <div className="auth-actions">
            <button
              className="button button-primary"
              type="button"
              disabled={pending}
              onClick={() => void decide(true)}
            >
              {pending ? "Saving…" : "Allow access"}
            </button>
            <button
              className="button button-secondary"
              type="button"
              disabled={pending}
              onClick={() => void decide(false)}
            >
              Deny
            </button>
          </div>
        </div>
      ) : !error ? (
        <p>Loading authorization details…</p>
      ) : null}
    </AuthLayout>
  );
}
