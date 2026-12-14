import { useEffect, useState } from "react";
import { getConnectors, revokeConnector, type CloudConnector } from "../cloud";
import { EmptyState, Icon, PageHeading, StatusDot } from "../components/ui";

const stateCopy = {
  active: { label: "Active", tone: "success" as const },
  paused: { label: "Paused", tone: "muted" as const },
  needs_attention: { label: "Needs attention", tone: "warning" as const },
  revoked: { label: "Revoked", tone: "muted" as const }
};

function capability(value: string) {
  switch (value) {
    case "automatic":
      return "Automatic";
    case "tool_based":
      return "Tool-based";
    case "session_based":
      return "Session-based";
    case "manual":
      return "Manual";
    case "unsupported":
      return "Unsupported";
    default:
      return "Not verified";
  }
}

function lastSeen(value: string | null) {
  if (!value) return "Never";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value)
  );
}

function ConnectorCard({
  connector,
  onRevoke
}: {
  connector: CloudConnector;
  onRevoke: () => void;
}) {
  const state = stateCopy[connector.status];
  return (
    <article className="connection-card">
      <header className="connection-card-heading">
        <span className="connection-card-mark" aria-hidden="true">
          <Icon name="plug" size={18} />
        </span>
        <div className="connection-card-title">
          <strong>{connector.providerId}</strong>
          <span className="connection-card-id">
            {connector.surface} · {connector.adapterVersion}
          </span>
        </div>
        <span className={`connection-state connection-state--${connector.status}`}>
          <StatusDot tone={state.tone} />
          {state.label}
        </span>
      </header>
      <dl className="connection-stats">
        <div>
          <dt>Capture</dt>
          <dd>{capability(connector.captureCapability)}</dd>
        </div>
        <div>
          <dt>Context</dt>
          <dd>{capability(connector.retrievalCapability)}</dd>
        </div>
        <div>
          <dt>Installation</dt>
          <dd>{connector.installationId}</dd>
        </div>
        <div>
          <dt>Last seen</dt>
          <dd>{lastSeen(connector.lastSeenAt)}</dd>
        </div>
      </dl>
      {connector.status !== "revoked" ? (
        <footer className="connection-card-actions">
          <button className="button button-danger-quiet" type="button" onClick={onRevoke}>
            <Icon name="trash" size={15} /> Revoke connector
          </button>
        </footer>
      ) : null}
    </article>
  );
}

export function ConnectionsPage() {
  const [connectors, setConnectors] = useState<CloudConnector[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  function load() {
    setLoading(true);
    void getConnectors()
      .then((result) => {
        setConnectors(result.connectors);
        setError(false);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function revoke(connector: CloudConnector) {
    if (!window.confirm(`Revoke ${connector.providerId}? Its credentials will stop working.`))
      return;
    await revokeConnector(connector.id);
    setNotice(`${connector.providerId} was revoked.`);
    load();
  }

  return (
    <>
      <PageHeading
        eyebrow="REAL INTEGRATIONS"
        title="Connections"
        description="See which assistants can capture and retrieve memory, and revoke access when you no longer need it."
      />
      <div className="connections-honesty">
        <span className="connections-honesty-icon">
          <Icon name="info" size={18} />
        </span>
        <div>
          <strong>Connectors are shown only after registration</strong>
          <p>
            Install Codex, Claude Code, or the OpenCode plugin with the NEURON CLI. Capture and
            context capabilities are reported separately; MCP access is tool-based, not automatic
            conversation monitoring.
          </p>
        </div>
      </div>
      {notice ? (
        <p className="connection-notice" role="status">
          <Icon name="check" size={15} />
          {notice}
        </p>
      ) : null}
      {error ? (
        <EmptyState
          icon="alert"
          title="Connectors could not be loaded"
          description="Check the API connection and try again."
        />
      ) : loading ? (
        <EmptyState
          icon="clock"
          title="Loading connectors"
          description="Reading your registered integrations."
        />
      ) : connectors.length === 0 ? (
        <EmptyState
          icon="connections"
          title="No connectors yet"
          description="Run the NEURON CLI setup to install a supported coding assistant. Registered connectors will appear here with their actual capabilities."
        />
      ) : (
        <div className="connection-grid">
          {connectors.map((connector) => (
            <ConnectorCard
              key={connector.id}
              connector={connector}
              onRevoke={() => void revoke(connector)}
            />
          ))}
        </div>
      )}
    </>
  );
}
