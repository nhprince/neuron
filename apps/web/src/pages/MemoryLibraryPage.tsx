import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { MemoryItem, MemoryKind, MemoryLifecycle } from "@neuron/contracts";
import { memoryService } from "../data/memory-workspace";
import { EmptyState, Icon, PageHeading } from "../components/ui";

type StatusFilter = "all" | MemoryLifecycle;
type KindFilter = "all" | MemoryKind;

const statusFilters: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All memories" },
  { value: "active", label: "Active" },
  { value: "candidate", label: "Needs review" },
  { value: "archived", label: "Archived" }
];

const kindOptions: { value: KindFilter; label: string }[] = [
  { value: "all", label: "All categories" },
  { value: "profile_fact", label: "Personal facts" },
  { value: "preference", label: "Preferences" },
  { value: "goal", label: "Goals" },
  { value: "experience", label: "Experience" },
  { value: "knowledge", label: "Knowledge" },
  { value: "project_overview", label: "Project overview" },
  { value: "feature", label: "Features" },
  { value: "architecture", label: "Architecture" },
  { value: "technology", label: "Technology" },
  { value: "decision", label: "Decisions" },
  { value: "constraint", label: "Constraints" },
  { value: "status", label: "Status" },
  { value: "milestone", label: "Milestones" },
  { value: "risk", label: "Risks" },
  { value: "open_question", label: "Open questions" },
  { value: "next_step", label: "Next steps" },
  { value: "temporary_context", label: "Temporary context" }
];

function kindLabel(kind: MemoryKind): string {
  return kindOptions.find((option) => option.value === kind)?.label ?? kind;
}

function statusLabel(status: MemoryLifecycle): string {
  const labels: Record<MemoryLifecycle, string> = {
    candidate: "Needs review",
    active: "Active",
    stale: "Stale",
    archived: "Archived",
    superseded: "Superseded",
    deleted: "Deleted"
  };
  return labels[status] ?? status;
}

function epistemicLabel(status: MemoryItem["epistemicStatus"]): string {
  const labels: Record<MemoryItem["epistemicStatus"], string> = {
    explicit: "Explicitly stated",
    inferred: "Inferred",
    confirmed: "User confirmed",
    imported: "Imported",
    disputed: "Disputed",
    retracted: "Retracted"
  };
  return labels[status] ?? status;
}

function dateLabel(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
}

function scopeLabel(memory: MemoryItem): string {
  return memory.scope.type === "global" ? "Personal memory" : `Project · ${memory.scope.projectId}`;
}

export default function MemoryLibraryPage() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [candidateCount, setCandidateCount] = useState(0);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftTags, setDraftTags] = useState("");

  const reload = useCallback(async () => {
    const options = {
      ...(statusFilter === "all" ? {} : { lifecycle: [statusFilter] }),
      ...(kindFilter === "all" ? {} : { kinds: [kindFilter] }),
      limit: 100
    };
    const [next, all] = await Promise.all([
      memoryService.searchMemories(query, options),
      memoryService.listMemories({ limit: 100 })
    ]);
    setMemories(next);
    setTotalCount(all.length);
    setCandidateCount(all.filter((memory) => memory.lifecycle === "candidate").length);
    setSelectedId((current) =>
      next.some((memory) => memory.id === current) ? current : (next[0]?.id ?? null)
    );
    return next;
  }, [kindFilter, query, statusFilter]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const options = {
          ...(statusFilter === "all" ? {} : { lifecycle: [statusFilter] }),
          ...(kindFilter === "all" ? {} : { kinds: [kindFilter] }),
          limit: 100
        };
        const [next, all] = await Promise.all([
          memoryService.searchMemories(query, options),
          memoryService.listMemories({ limit: 100 })
        ]);
        if (!active) return;
        setMemories(next);
        setTotalCount(all.length);
        setCandidateCount(all.filter((memory) => memory.lifecycle === "candidate").length);
        setSelectedId((current) =>
          next.some((memory) => memory.id === current) ? current : (next[0]?.id ?? null)
        );
        setError(null);
      } catch {
        if (active) setError("The preview memory repository could not be loaded.");
      }
    })();
    return () => {
      active = false;
    };
  }, [kindFilter, query, statusFilter]);

  const selected = memories.find((memory) => memory.id === selectedId) ?? null;

  function startEditing() {
    if (!selected) return;
    setDraftTitle(selected.title);
    setDraftContent(selected.content);
    setDraftTags(selected.tags.join(", "));
    setEditing(true);
    setError(null);
  }

  async function runOperation(operation: () => Promise<MemoryItem>, successMessage: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await operation();
      const refreshed = await reload();
      if (updated.lifecycle !== "deleted" && refreshed.some((memory) => memory.id === updated.id)) {
        setSelectedId(updated.id);
      }
      setNotice(successMessage);
      setEditing(false);
      setConfirmDelete(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The operation could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    await runOperation(
      () =>
        memoryService.updateMemory(selected.id, selected.version, {
          title: draftTitle,
          content: draftContent,
          tags: draftTags.split(",")
        }),
      "Memory updated in this development preview."
    );
  }

  const countText = `${memories.length} of ${totalCount} demo memories`;

  return (
    <>
      <PageHeading
        eyebrow="YOUR KNOWLEDGE"
        title="Memory"
        description="Find, inspect, and manage the details and context worth keeping."
        action={
          <button
            className="button button-primary"
            type="button"
            disabled
            title="Memory capture is not implemented yet"
          >
            <Icon name="plus" size={16} /> Add memory
          </button>
        }
      />

      <div className="memory-preview-note">
        <span className="memory-preview-note-icon">
          <Icon name="info" size={16} />
        </span>
        <div>
          <strong>Stored on this device, and not encrypted yet</strong>
          <p>
            These memories persist in this browser and survive a reload. They are stored as plain
            text in browser storage: clearing site data clears them, and anyone with access to this
            browser profile can read them. Encryption is waiting on a security review.
          </p>
        </div>
        <span className="memory-preview-label">LOCAL · UNENCRYPTED</span>
      </div>

      <div className="memory-library-toolbar">
        <label className="memory-search">
          <Icon name="search" size={17} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search titles, details, or tags..."
            aria-label="Search memories"
          />
          {query ? (
            <button
              type="button"
              className="icon-button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
            >
              <Icon name="x" size={15} />
            </button>
          ) : null}
        </label>
        <label className="memory-kind-select">
          <span className="sr-only">Filter by category</span>
          <select
            value={kindFilter}
            onChange={(event) => setKindFilter(event.target.value as KindFilter)}
          >
            {kindOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <Icon name="filter" size={15} />
        </label>
      </div>

      <div className="memory-filter-row" role="group" aria-label="Filter by memory status">
        {statusFilters.map((filter) => (
          <button
            key={filter.value}
            type="button"
            className={`memory-filter-chip ${statusFilter === filter.value ? "is-active" : ""}`}
            onClick={() => setStatusFilter(filter.value)}
            aria-pressed={statusFilter === filter.value}
          >
            {filter.label}
            {filter.value === "candidate" ? (
              <span className="filter-count">{candidateCount}</span>
            ) : null}
          </button>
        ))}
        <span className="memory-result-count">{countText}</span>
      </div>

      {error ? (
        <div className="memory-error" role="alert">
          <Icon name="alert" size={16} />
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="memory-success" role="status">
          <Icon name="check" size={16} />
          {notice}
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message">
            <Icon name="x" size={14} />
          </button>
        </div>
      ) : null}

      <div className="memory-library-layout">
        <section className="memory-list-panel" aria-label="Memory results">
          <div className="memory-list-heading">
            <div>
              <h2>All memories</h2>
              <span>Organized with source context</span>
            </div>
            <span className="memory-list-total">{memories.length}</span>
          </div>

          {memories.length === 0 ? (
            <EmptyState
              icon="search"
              title="No memories match this view"
              description="Try another search term or change the status and category filters."
            />
          ) : (
            <div className="memory-list">
              {memories.map((memory) => (
                <button
                  type="button"
                  key={memory.id}
                  className={`memory-list-item ${selectedId === memory.id ? "is-selected" : ""}`}
                  onClick={() => setSelectedId(memory.id)}
                  aria-pressed={selectedId === memory.id}
                >
                  <span className={`memory-kind-mark kind-${memory.kind}`}>
                    <Icon name={memory.scope.type === "project" ? "folder" : "memory"} size={17} />
                  </span>
                  <span className="memory-list-copy">
                    <span className="memory-list-title">{memory.title}</span>
                    <span className="memory-list-excerpt">{memory.content}</span>
                    <span className="memory-list-meta">
                      <span>{kindLabel(memory.kind)}</span>
                      <span className="meta-dot">·</span>
                      <span>{scopeLabel(memory)}</span>
                    </span>
                  </span>
                  <span className={`memory-status status-${memory.lifecycle}`}>
                    {statusLabel(memory.lifecycle)}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="memory-list-footer">
            <span>Search includes active, proposed, and archived records.</span>
            <span>Assistant retrieval uses a stricter eligibility filter.</span>
          </div>
        </section>

        <aside className="memory-detail-panel" aria-label="Selected memory details">
          {selected ? (
            <>
              <div className="memory-detail-topline">
                <span className="eyebrow">MEMORY DETAILS</span>
                <span className={`memory-status status-${selected.lifecycle}`}>
                  {statusLabel(selected.lifecycle)}
                </span>
              </div>
              <div className="memory-detail-kind">
                <span className="detail-kind-icon">
                  <Icon name={selected.scope.type === "project" ? "folder" : "memory"} size={17} />
                </span>
                {kindLabel(selected.kind)}
              </div>
              <h2>{selected.title}</h2>
              <p className="memory-detail-content">{selected.content}</p>

              {selected.lifecycle === "candidate" ? (
                <div className="review-explainer">
                  <strong>This memory needs your review.</strong>
                  <p>
                    Approval makes it available to eligible retrieval. Confirmation additionally
                    records that you verified the information.
                  </p>
                </div>
              ) : null}

              <div className="memory-detail-actions">
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={startEditing}
                  disabled={busy || selected.lifecycle === "superseded"}
                >
                  <Icon name="edit" size={15} /> Edit
                </button>
                {selected.lifecycle === "candidate" ? (
                  <>
                    <button
                      className="button button-primary"
                      type="button"
                      onClick={() =>
                        void runOperation(
                          () => memoryService.approveMemory(selected.id, selected.version),
                          "Memory approved. Its original evidence classification is unchanged."
                        )
                      }
                      disabled={busy}
                    >
                      <Icon name="check" size={15} /> Approve
                    </button>
                    {selected.epistemicStatus !== "confirmed" ? (
                      <button
                        className="button button-quiet"
                        type="button"
                        onClick={() =>
                          void runOperation(
                            () => memoryService.confirmMemory(selected.id, selected.version),
                            "Memory confirmed by the user."
                          )
                        }
                        disabled={busy}
                      >
                        Confirm as true
                      </button>
                    ) : null}
                  </>
                ) : null}
                {selected.lifecycle === "archived" ? (
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={() =>
                      void runOperation(
                        () => memoryService.restoreMemory(selected.id, selected.version),
                        "Memory restored to active status."
                      )
                    }
                    disabled={busy}
                  >
                    <Icon name="restore" size={15} /> Restore
                  </button>
                ) : null}
                {selected.lifecycle === "active" || selected.lifecycle === "stale" ? (
                  <button
                    className="button button-secondary"
                    type="button"
                    onClick={() =>
                      void runOperation(
                        () => memoryService.archiveMemory(selected.id, selected.version),
                        "Memory archived."
                      )
                    }
                    disabled={busy}
                  >
                    <Icon name="archive" size={15} /> Archive
                  </button>
                ) : null}
                <button
                  className="button button-danger-quiet"
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  disabled={busy}
                >
                  <Icon name="trash" size={15} /> Delete
                </button>
              </div>

              <div className="memory-detail-section">
                <h3>About this memory</h3>
                <dl className="memory-facts">
                  <div>
                    <dt>Source confidence</dt>
                    <dd>{Math.round(selected.confidence * 100)}%</dd>
                  </div>
                  <div>
                    <dt>Evidence</dt>
                    <dd>{epistemicLabel(selected.epistemicStatus)}</dd>
                  </div>
                  <div>
                    <dt>Sensitivity</dt>
                    <dd>{selected.sensitivity}</dd>
                  </div>
                  <div>
                    <dt>Scope</dt>
                    <dd>{scopeLabel(selected)}</dd>
                  </div>
                  <div>
                    <dt>Version</dt>
                    <dd>v{selected.version}</dd>
                  </div>
                  <div>
                    <dt>Updated</dt>
                    <dd>{dateLabel(selected.updatedAt)}</dd>
                  </div>
                </dl>
              </div>

              <div className="memory-detail-section">
                <h3>Tags</h3>
                <div className="memory-tags">
                  {selected.tags.map((tag) => (
                    <span className="memory-tag" key={tag}>
                      <Icon name="tag" size={11} />
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="memory-detail-section source-section">
                <h3>Source & provenance</h3>
                <div className="source-reference">
                  <span className="source-reference-icon">
                    <Icon name="layers" size={15} />
                  </span>
                  <div>
                    <strong>Development sample source</strong>
                    <span>{selected.sourceRefs.join(", ")}</span>
                  </div>
                </div>
                <p>
                  Source references are preserved when this memory is edited. This sample does not
                  contain real provider or conversation data.
                </p>
                {selected.scope.type === "project" ? (
                  <a
                    className="project-dossier-link"
                    href={`/app/projects/${encodeURIComponent(selected.scope.projectId)}`}
                  >
                    <Icon name="folder" size={14} /> Open project dossier{" "}
                    <Icon name="arrow-up-right" size={13} />
                  </a>
                ) : null}
              </div>
            </>
          ) : (
            <EmptyState
              icon="memory"
              title="Choose a memory"
              description="Select an item from the list to inspect its details, evidence, and available actions."
            />
          )}
        </aside>
      </div>

      {editing && selected ? (
        <div
          className="memory-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditing(false);
          }}
        >
          <section
            className="memory-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-memory-title"
          >
            <div className="memory-modal-header">
              <div>
                <p className="eyebrow">MEMORY LIBRARY</p>
                <h2 id="edit-memory-title">Edit memory</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setEditing(false)}
                aria-label="Close editor"
              >
                <Icon name="x" size={18} />
              </button>
            </div>
            <form onSubmit={saveEdit}>
              <label className="memory-form-field">
                Title
                <input
                  value={draftTitle}
                  onChange={(event) => setDraftTitle(event.target.value)}
                  maxLength={240}
                  required
                />
              </label>
              <label className="memory-form-field">
                Details
                <textarea
                  value={draftContent}
                  onChange={(event) => setDraftContent(event.target.value)}
                  rows={6}
                  required
                />
              </label>
              <label className="memory-form-field">
                Tags <span className="form-hint">Separate tags with commas.</span>
                <input value={draftTags} onChange={(event) => setDraftTags(event.target.value)} />
              </label>
              <div className="memory-form-notice">
                <Icon name="info" size={15} />
                Source references, scope, sensitivity, and evidence status are preserved.
              </div>
              <div className="memory-modal-actions">
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => setEditing(false)}
                >
                  Cancel
                </button>
                <button className="button button-primary" type="submit" disabled={busy}>
                  {busy ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {confirmDelete && selected ? (
        <div className="memory-modal-backdrop" role="presentation">
          <section
            className="memory-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-memory-title"
            aria-describedby="delete-memory-description"
          >
            <span className="confirm-warning-icon">
              <Icon name="trash" size={20} />
            </span>
            <h2 id="delete-memory-title">Delete this memory?</h2>
            <p id="delete-memory-description">
              The memory will be marked as deleted in this preview. A production vault will retain a
              deletion tombstone so the item cannot silently return during sync.
            </p>
            <div className="memory-modal-actions">
              <button
                className="button button-secondary"
                type="button"
                onClick={() => setConfirmDelete(false)}
              >
                Keep memory
              </button>
              <button
                className="button button-danger"
                type="button"
                onClick={() =>
                  void runOperation(
                    () => memoryService.deleteMemory(selected.id, selected.version),
                    "Memory deletion tombstone created in this preview."
                  )
                }
                disabled={busy}
              >
                {busy ? "Deleting..." : "Delete memory"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
