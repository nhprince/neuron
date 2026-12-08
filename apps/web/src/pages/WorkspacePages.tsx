import { useEffect, useState } from "react";
import type { MemoryItem } from "@neuron/contracts";
import { createMemoryPreviewService } from "../dev/memory-preview";
import { EmptyState, Icon, PageHeading, StatusDot, type ApiState } from "../components/ui";

const kindLabels: Record<string, string> = {
  profile_fact: "Personal fact",
  preference: "Preference",
  goal: "Goal",
  experience: "Experience",
  knowledge: "Knowledge",
  project_overview: "Project overview",
  feature: "Feature",
  architecture: "Architecture",
  technology: "Technology",
  decision: "Decision",
  constraint: "Constraint",
  status: "Status",
  milestone: "Milestone",
  risk: "Risk",
  open_question: "Open question",
  next_step: "Next step",
  temporary_context: "Temporary context"
};

function shortDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
}

function OverviewPage({ apiState }: { apiState: ApiState }) {
  // Real domain service over the synthetic preview records, the same one the
  // Memory Library uses. Counts and activity are computed, never hardcoded.
  const [service] = useState(() => createMemoryPreviewService());
  const [total, setTotal] = useState<number | null>(null);
  const [candidates, setCandidates] = useState(0);
  const [recent, setRecent] = useState<MemoryItem[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void service
      .listMemories({ limit: 100 })
      .then((memories) => {
        if (!active) return;
        setTotal(memories.length);
        setCandidates(memories.filter((memory) => memory.lifecycle === "candidate").length);
        setRecent(
          [...memories]
            .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
            .slice(0, 4)
        );
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [service]);

  const hasMemories = (total ?? 0) > 0;

  return (
    <>
      <PageHeading
        eyebrow="YOUR PERSONAL MEMORY"
        title="A little more continuity."
        description="Your knowledge, preferences, and projects — ready to stay connected."
        action={
          <a className="button button-primary" href="/app/memory">
            Explore memory <Icon name="arrow-right" size={16} />
          </a>
        }
      />

      <section className="overview-hero">
        <div className="overview-hero-copy">
          <span className="hero-kicker">
            <span className="hero-kicker-dot" /> YOUR MEMORY SPACE
          </span>
          <h2>
            Everything important,
            <br />
            <span>in one place.</span>
          </h2>
          <p>
            NEURON is being built to keep the context you create across supported AI tools
            organized, portable, and under your control.
          </p>
          <a href="/app/memory" className="text-link">
            See how memory is organized <Icon name="arrow-up-right" size={15} />
          </a>
        </div>
        <div className="memory-visual" aria-hidden="true">
          <div className="memory-visual-orbit orbit-a" />
          <div className="memory-visual-orbit orbit-b" />
          <div className="memory-visual-orbit orbit-c" />
          <div className="memory-visual-core">
            <Icon name="command" size={28} />
          </div>
          <span className="memory-node node-a">
            <Icon name="folder" size={15} />
          </span>
          <span className="memory-node node-b">
            <Icon name="layers" size={15} />
          </span>
          <span className="memory-node node-c">
            <Icon name="sparkles" size={15} />
          </span>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">YOUR WORKSPACE</p>
            <h2>Start with the essentials</h2>
          </div>
          <span className="section-caption">Your space is being prepared</span>
        </div>
        <div className="workspace-grid">
          <a className="workspace-card" href="/app/memory">
            <div className="workspace-card-top">
              <span className="workspace-icon workspace-icon-yellow">
                <Icon name="memory" size={19} />
              </span>
              <span className="quiet-tag">
                {total === null ? "LOADING" : `${total} DEMO RECORDS`}
              </span>
            </div>
            <h3>Memory library</h3>
            <p>A clear, searchable home for the facts and context worth keeping.</p>
            <span className="card-link">
              Explore memory <Icon name="chevron-right" size={15} />
            </span>
          </a>
          <a className="workspace-card" href="/app/setup">
            <div className="workspace-card-top">
              <span className="workspace-icon workspace-icon-neutral">
                <Icon name="plug" size={19} />
              </span>
              <span className="quiet-tag">PREVIEW ONLY</span>
            </div>
            <h3>Guided setup</h3>
            <p>The setup flow: your memory space, connecting an assistant, privacy defaults.</p>
            <span className="card-link">
              Open setup <Icon name="chevron-right" size={15} />
            </span>
          </a>
          <a className="workspace-card" href="/app/connections">
            <div className="workspace-card-top">
              <span className="workspace-icon workspace-icon-neutral">
                <Icon name="connections" size={19} />
              </span>
              <span className="quiet-tag">NOT CONNECTED</span>
            </div>
            <h3>AI connections</h3>
            <p>Choose which supported tools can contribute to or retrieve your memory.</p>
            <span className="card-link">
              View connections <Icon name="chevron-right" size={15} />
            </span>
          </a>
          <a className="workspace-card" href="/app/privacy">
            <div className="workspace-card-top">
              <span className="workspace-icon workspace-icon-neutral">
                <Icon name="shield" size={19} />
              </span>
              <span className="quiet-tag">REVIEW SETTINGS</span>
            </div>
            <h3>Privacy & ownership</h3>
            <p>Understand the trust boundaries and the controls being built for you.</p>
            <span className="card-link">
              Explore privacy <Icon name="chevron-right" size={15} />
            </span>
          </a>
        </div>
      </section>

      <section className="lower-grid">
        <article className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">LATEST UPDATES</p>
              <h2>Recent activity</h2>
            </div>
            <span className="panel-icon">
              <Icon name="activity" size={17} />
            </span>
          </div>
          {error ? (
            <EmptyState
              icon="alert"
              title="Activity could not be loaded"
              description="The preview memory repository could not be read."
              note="Reload the page to try again."
            />
          ) : total === null ? (
            <EmptyState
              icon="clock"
              title="Loading activity"
              description="Reading the preview memory repository."
            />
          ) : hasMemories ? (
            <>
              <ul className="activity-list">
                {recent.map((memory) => (
                  <li key={memory.id}>
                    <span className="activity-dot" aria-hidden="true" />
                    <div>
                      <strong>{memory.title}</strong>
                      <span>
                        {kindLabels[memory.kind] ?? memory.kind}
                        {memory.scope.type === "project"
                          ? ` · Project · ${memory.scope.projectId}`
                          : " · Personal memory"}
                        {" · "}
                        {shortDate(memory.updatedAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              {candidates > 0 ? (
                <p className="activity-foot">
                  {candidates} {candidates === 1 ? "memory" : "memories"} waiting for your review.{" "}
                  <a href="/app/memory">Review them</a>.
                </p>
              ) : null}
            </>
          ) : (
            <EmptyState
              icon="clock"
              title="Nothing to show just yet"
              description="When memories are captured or updated, you'll see a clear history here."
            />
          )}
        </article>
        <article className="panel status-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">SYSTEM STATUS</p>
              <h2>Foundation status</h2>
            </div>
            <span className="panel-icon">
              <Icon name="info" size={17} />
            </span>
          </div>
          <div className="status-list">
            <div className="status-row">
              <span>Application API</span>
              <span className={`status-value ${apiState}`}>
                <StatusDot
                  tone={
                    apiState === "online" ? "success" : apiState === "offline" ? "warning" : "muted"
                  }
                />
                {apiState === "online"
                  ? "Reachable"
                  : apiState === "offline"
                    ? "Unavailable"
                    : "Checking"}
              </span>
            </div>
            <div className="status-row">
              <span>Local memory storage</span>
              <span className="status-value">
                <StatusDot />
                Not connected
              </span>
            </div>
            <div className="status-row">
              <span>Assistant integrations</span>
              <span className="status-value">
                <StatusDot />
                Not connected
              </span>
            </div>
            <div className="status-row">
              <span>Encrypted sync</span>
              <span className="status-value">
                <StatusDot />
                Not available yet
              </span>
            </div>
          </div>
          <p className="status-footnote">
            Statuses describe the current development build, not a production security
            certification.
          </p>
        </article>
      </section>
    </>
  );
}

function ConnectionsPage() {
  return (
    <>
      <PageHeading
        eyebrow="YOUR AI TOOLKIT"
        title="Connections"
        description="Choose which supported tools can contribute to or retrieve your memory."
      />
      <div className="page-notice">
        <span className="notice-icon">
          <Icon name="info" size={17} />
        </span>
        <p>
          <strong>No assistant integrations are connected.</strong> Provider adapters and their
          permission flows are not implemented in this build. We will only show a connection as
          available after its capabilities have been verified.
        </p>
      </div>
      <section className="capability-intro">
        <div>
          <span className="capability-mark">
            <Icon name="connections" size={21} />
          </span>
        </div>
        <div>
          <h2>One connection can have different capabilities.</h2>
          <p>
            NEURON will show capture and context retrieval separately, so you know exactly what each
            integration can do.
          </p>
        </div>
      </section>
      <div className="capability-grid">
        <article className="capability-card">
          <span className="capability-icon">
            <Icon name="download" size={18} />
          </span>
          <h3>Capture information</h3>
          <p>Receive selected or supported conversation information with permission.</p>
          <span className="capability-state">Not available yet</span>
        </article>
        <article className="capability-card">
          <span className="capability-icon">
            <Icon name="search" size={18} />
          </span>
          <h3>Retrieve context</h3>
          <p>Provide relevant memory to an assistant when an authorized request is made.</p>
          <span className="capability-state">Not available yet</span>
        </article>
        <article className="capability-card">
          <span className="capability-icon">
            <Icon name="activity" size={18} />
          </span>
          <h3>Background activity</h3>
          <p>Understand when an integration is active, paused, or needs attention.</p>
          <span className="capability-state">Not available yet</span>
        </article>
      </div>
      <div className="memory-empty-panel compact-empty">
        <EmptyState
          icon="connections"
          title="Your connected tools will appear here"
          description="Connection setup will become available when a supported provider adapter is ready."
        />
      </div>
    </>
  );
}

function PrivacyPage() {
  return (
    <>
      <PageHeading
        eyebrow="CONTROL & OWNERSHIP"
        title="Privacy"
        description="Understand where your information lives and decide how it can be used."
      />
      <div className="privacy-hero">
        <div className="privacy-hero-icon">
          <Icon name="shield" size={24} />
        </div>
        <div>
          <p className="eyebrow">A PRINCIPLE, NOT A BADGE</p>
          <h2>Your memory should stay yours.</h2>
          <p>
            NEURON is being designed around user ownership, narrow permissions, and transparent data
            handling.
          </p>
        </div>
      </div>
      <div className="privacy-grid">
        <article className="privacy-card">
          <span className="privacy-card-icon">
            <Icon name="lock" size={19} />
          </span>
          <h3>Vault protection</h3>
          <p>
            Local encryption and encrypted synchronization require implementation and security
            review before they can be represented as active.
          </p>
          <span className="plain-state">Not configured in this build</span>
        </article>
        <article className="privacy-card">
          <span className="privacy-card-icon">
            <Icon name="command" size={19} />
          </span>
          <h3>Device access</h3>
          <p>Device enrollment, session management, and key recovery are not connected yet.</p>
          <span className="plain-state">Not available yet</span>
        </article>
        <article className="privacy-card">
          <span className="privacy-card-icon">
            <Icon name="download" size={19} />
          </span>
          <h3>Export & deletion</h3>
          <p>
            Portable export and verified deletion workflows will be available after persistent
            memory storage is implemented.
          </p>
          <span className="plain-state">Not available yet</span>
        </article>
      </div>
      <section className="trust-boundary">
        <div className="trust-boundary-heading">
          <Icon name="info" size={18} />
          <h2>Understand the trust boundary</h2>
        </div>
        <p>
          Encrypted storage can protect information at rest. When you explicitly send memory context
          to an AI provider, that provider receives the information needed to answer your request
          and handles it under its own policies.
        </p>
        <p>
          NEURON will make these sharing decisions visible and permission-controlled. This preview
          does not yet implement encryption, provider access, or permission management.
        </p>
      </section>
    </>
  );
}

export { OverviewPage, ConnectionsPage, PrivacyPage };
