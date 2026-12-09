import { useEffect, useRef, useState } from "react";
import { Icon, StatusDot } from "../components/ui";
import {
  AUTO_SYNC_INTERVAL_MS_EXPORT,
  connectionManager,
  type Connection
} from "../data/connection-manager";
import type { MemoryItem } from "@neuron/contracts";

/**
 * Connections: multiple assistants, each with its own replica, synced
 * automatically in both directions.
 *
 * Honest by construction. These connections are local bridges - they genuinely
 * push and pull memories, but they are not wired to any AI provider, because no
 * provider has been chosen and the repository's rule is never to imply a
 * capability that has not been verified. The page says exactly that rather than
 * showing a "connected" badge that means nothing.
 */

const STATE_COPY: Record<
  Connection["state"],
  { label: string; tone: "success" | "warning" | "muted" }
> = {
  connecting: { label: "Connecting", tone: "muted" },
  connected: { label: "Connected", tone: "success" },
  syncing: { label: "Syncing", tone: "success" },
  paused: { label: "Paused", tone: "muted" },
  "needs-attention": { label: "Needs attention", tone: "warning" }
};

function relativeTime(iso: string | null): string {
  if (!iso) return "Never";
  const seconds = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (seconds < 10) return "Just now";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

function ConnectionCard({ connection }: { connection: Connection }) {
  const [replicaCount, setReplicaCount] = useState<number | null>(null);
  const copy = STATE_COPY[connection.state];

  useEffect(() => {
    let active = true;
    void connectionManager.replicaRecords(connection.id).then((records) => {
      if (active) setReplicaCount(records.length);
    });
    return () => {
      active = false;
    };
  }, [connection.id, connection.lastSyncedAt]);

  return (
    <article className="connection-card">
      <header className="connection-card-heading">
        <span className="connection-card-mark" aria-hidden="true">
          <Icon name="plug" size={18} />
        </span>
        <div className="connection-card-title">
          <strong>{connection.label}</strong>
          <span className="connection-card-id">{connection.id}</span>
        </div>
        <span className={`connection-state connection-state--${connection.state}`}>
          <StatusDot tone={copy.tone} />
          {copy.label}
        </span>
      </header>

      <dl className="connection-stats">
        <div>
          <dt>Memories pulled</dt>
          <dd>{connection.totalPulled}</dd>
        </div>
        <div>
          <dt>Memories pushed</dt>
          <dd>{connection.totalPushed}</dd>
        </div>
        <div>
          <dt>In its replica</dt>
          <dd>{replicaCount === null ? "…" : replicaCount}</dd>
        </div>
        <div>
          <dt>Last sync</dt>
          <dd>{relativeTime(connection.lastSyncedAt)}</dd>
        </div>
      </dl>

      <footer className="connection-card-actions">
        {connection.state === "paused" ? (
          <button
            className="button button-primary"
            type="button"
            onClick={() => connectionManager.resume(connection.id)}
          >
            <Icon name="restore" size={15} /> Resume
          </button>
        ) : (
          <button
            className="button button-secondary"
            type="button"
            onClick={() => connectionManager.pause(connection.id)}
          >
            <Icon name="pause" size={15} /> Pause
          </button>
        )}
        <button
          className="button button-secondary"
          type="button"
          onClick={() => void connectionManager.syncOne(connection.id)}
          disabled={connection.state === "paused"}
        >
          <Icon name="activity" size={15} /> Sync now
        </button>
        <button
          className="button button-danger-quiet"
          type="button"
          onClick={() => connectionManager.remove(connection.id)}
        >
          <Icon name="trash" size={15} /> Remove
        </button>
      </footer>
    </article>
  );
}

function ConnectionsPage() {
  const [connections, setConnections] = useState<Connection[]>(() => connectionManager.list());
  const [label, setLabel] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const started = useRef(false);

  // Re-render whenever the manager changes, and run the automatic sync loop for
  // as long as the page is mounted.
  useEffect(() => {
    const unsubscribe = connectionManager.subscribe(() => {
      setConnections(connectionManager.list());
    });
    if (!started.current) {
      started.current = true;
      connectionManager.start();
    }
    return unsubscribe;
  }, []);

  function add(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = label.trim();
    if (trimmed.length === 0) return;

    connectionManager.add(trimmed);
    setLabel("");
    setNotice(
      `Connected "${trimmed}". Sync runs automatically every ${AUTO_SYNC_INTERVAL_MS_EXPORT / 1000}s.`
    );
  }

  return (
    <>
      <h1 className="page-title">Connections</h1>
      <p className="page-lede">
        Connect the same assistant from several accounts. Each connection keeps its own copy of your
        memories, and the two are kept in step automatically in both directions.
      </p>

      <div className="connections-honesty">
        <span className="connections-honesty-icon">
          <Icon name="info" size={18} />
        </span>
        <div>
          <strong>These are local bridges, not real assistants</strong>
          <p>
            A connection genuinely pushes and pulls your memories, so you can watch the sync work.
            It is not connected to any AI provider: no provider has been verified yet, and NEURON
            does not show a connection as working before that happens. When a real adapter exists,
            this screen is unchanged - the adapter takes the place of the bridge.
          </p>
        </div>
      </div>

      <form className="connection-form" onSubmit={add}>
        <label className="connection-form-field">
          <span>Connection name</span>
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="e.g. Assistant · work account"
            maxLength={80}
            required
          />
        </label>
        <button className="button button-primary" type="submit">
          <Icon name="plus" size={16} /> Connect
        </button>
      </form>

      {notice ? (
        <p className="connection-notice" role="status">
          <Icon name="check" size={15} />
          {notice}
        </p>
      ) : null}

      {connections.length === 0 ? (
        <div className="memory-empty-panel compact-empty">
          <div className="empty-state">
            <div className="empty-state-icon">
              <Icon name="connections" size={22} />
            </div>
            <h3>No connections yet</h3>
            <p>
              Add one above. Its replica is created immediately and the first sync starts at once.
            </p>
          </div>
        </div>
      ) : (
        <div className="connection-grid">
          {connections.map((connection) => (
            <ConnectionCard key={connection.id} connection={connection} />
          ))}
        </div>
      )}
    </>
  );
}

export { ConnectionsPage };
export type { MemoryItem };
