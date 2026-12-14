import { useEffect, useState } from "react";
import type { MemoryItem } from "@neuron/contracts";
import { getMemories, getMemoryEvidence, type CloudEvidence } from "../cloud";
import { EmptyState, Icon, PageHeading } from "../components/ui";

const kindOptions = [
  "profile_fact",
  "preference",
  "goal",
  "experience",
  "knowledge",
  "project_overview",
  "feature",
  "architecture",
  "technology",
  "decision",
  "constraint",
  "status",
  "milestone",
  "risk",
  "open_question",
  "next_step",
  "temporary_context"
] as const;

function label(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function date(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
}

function MemoryDetail({ memory, onClose }: { memory: MemoryItem; onClose: () => void }) {
  const [evidence, setEvidence] = useState<CloudEvidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getMemoryEvidence(memory.id, memory.version)
      .then((result) => {
        if (active) setEvidence(result.evidence);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [memory.id, memory.version]);

  return (
    <aside className="memory-detail" aria-label={`Details for ${memory.title}`}>
      <div className="memory-detail-heading">
        <div>
          <p className="eyebrow">MEMORY & EVIDENCE</p>
          <h2>{memory.title}</h2>
        </div>
        <button
          className="icon-button"
          type="button"
          onClick={onClose}
          aria-label="Close memory details"
        >
          <Icon name="x" size={17} />
        </button>
      </div>
      <div className="memory-detail-body">
        <p className="memory-detail-content">{memory.content}</p>
        <dl className="memory-detail-meta">
          <div>
            <dt>Kind</dt>
            <dd>{label(memory.kind)}</dd>
          </div>
          <div>
            <dt>Scope</dt>
            <dd>{memory.scope.type === "project" ? memory.scope.projectId : "Global"}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{label(memory.lifecycle)}</dd>
          </div>
          <div>
            <dt>Confidence</dt>
            <dd>{Math.round(memory.confidence * 100)}%</dd>
          </div>
          <div>
            <dt>Epistemic status</dt>
            <dd>{label(memory.epistemicStatus)}</dd>
          </div>
          <div>
            <dt>Sensitivity</dt>
            <dd>{label(memory.sensitivity)}</dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>{date(memory.updatedAt)}</dd>
          </div>
        </dl>
        <section className="memory-detail-section">
          <h3>Source evidence</h3>
          {loading ? <p>Loading source messages…</p> : null}
          {error ? <p className="form-error">Source evidence could not be loaded.</p> : null}
          {!loading && !error && evidence.length === 0 ? (
            <p>No source evidence is available.</p>
          ) : null}
          <div className="evidence-list">
            {evidence.map((item) => (
              <article className="evidence-card" key={item.sourceMessageId}>
                <div className="evidence-card-heading">
                  <span className="quiet-tag">{label(item.role)}</span>
                  <span>{date(item.occurredAt)}</span>
                </div>
                <p>{item.content}</p>
                <small>
                  {item.conversationId} · {item.sourceMessageId}
                </small>
                {item.sourceUri ? (
                  <a href={item.sourceUri} target="_blank" rel="noreferrer">
                    Open source <Icon name="external" size={13} />
                  </a>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}

export default function MemoryLibraryPage() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [selected, setSelected] = useState<MemoryItem | null>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [lifecycle, setLifecycle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("query", query.trim());
      if (kind) params.set("kind", kind);
      if (lifecycle) params.set("lifecycle", lifecycle);
      void getMemories(`?${params.toString()}`)
        .then((result) => {
          if (active) {
            setMemories(result.memories);
            setError(false);
          }
        })
        .catch(() => {
          if (active) setError(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [query, kind, lifecycle]);

  return (
    <>
      <PageHeading
        eyebrow="YOUR CLOUD KNOWLEDGE"
        title="Memory"
        description="Search the durable details NEURON learned and inspect the evidence behind every memory."
      />
      <div className="memory-library-toolbar">
        <label className="memory-search">
          <Icon name="search" size={17} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search titles, details, or tags…"
            aria-label="Search memories"
          />
          {query ? (
            <button
              className="icon-button"
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
            >
              <Icon name="x" size={15} />
            </button>
          ) : null}
        </label>
        <label className="memory-kind-select">
          <span className="sr-only">Filter by category</span>
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="">All categories</option>
            {kindOptions.map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </select>
          <Icon name="filter" size={16} />
        </label>
        <label className="memory-kind-select">
          <span className="sr-only">Filter by lifecycle</span>
          <select value={lifecycle} onChange={(event) => setLifecycle(event.target.value)}>
            <option value="">All states</option>
            {["candidate", "active", "stale", "archived", "superseded", "deleted"].map((state) => (
              <option key={state} value={state}>
                {label(state)}
              </option>
            ))}
          </select>
          <Icon name="filter" size={16} />
        </label>
      </div>

      {error ? (
        <EmptyState
          icon="alert"
          title="Memories could not be loaded"
          description="Check the API connection and try again."
        />
      ) : loading ? (
        <EmptyState
          icon="clock"
          title="Loading memories"
          description="Reading your cloud memory library."
        />
      ) : memories.length === 0 ? (
        <EmptyState
          icon="memory"
          title={query || kind || lifecycle ? "No memories match" : "No memories yet"}
          description={
            query || kind || lifecycle
              ? "Try clearing a filter or using a broader search."
              : "Use a supported assistant and NEURON will preserve durable project and personal context here."
          }
        />
      ) : (
        <div className="memory-list" aria-label="Cloud memories">
          {memories.map((memory) => (
            <button
              className="memory-list-item"
              key={memory.id}
              type="button"
              onClick={() => setSelected(memory)}
            >
              <span className="memory-list-item-main">
                <span className="memory-kind">{label(memory.kind)}</span>
                <strong>{memory.title}</strong>
                <span className="memory-list-item-content">{memory.content}</span>
                <span className="memory-list-item-meta">
                  {memory.scope.type === "project" ? memory.scope.projectId : "Global"} ·{" "}
                  {label(memory.lifecycle)} · {date(memory.updatedAt)}
                </span>
              </span>
              <span className="memory-list-item-side">
                <span className={`sensitivity sensitivity-${memory.sensitivity}`}>
                  {label(memory.sensitivity)}
                </span>
                <span>{Math.round(memory.confidence * 100)}% confidence</span>
                <Icon name="chevron-right" size={16} />
              </span>
            </button>
          ))}
        </div>
      )}
      {selected ? <MemoryDetail memory={selected} onClose={() => setSelected(null)} /> : null}
    </>
  );
}
