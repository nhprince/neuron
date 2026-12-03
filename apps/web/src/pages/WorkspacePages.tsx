import { EmptyState, Icon, PageHeading, StatusDot, type ApiState } from "../components/ui";

function OverviewPage({ apiState }: { apiState: ApiState }) {
  return (
    <>
      <PageHeading
        eyebrow="YOUR PERSONAL MEMORY"
        title="A little more continuity."
        description="Your knowledge, preferences, and projects — ready to stay connected."
        action={<a className="button button-primary" href="/app/memory">Explore memory <Icon name="arrow-right" size={16} /></a>}
      />

      <section className="overview-hero">
        <div className="overview-hero-copy">
          <span className="hero-kicker"><span className="hero-kicker-dot" /> YOUR MEMORY SPACE</span>
          <h2>Everything important,<br /><span>in one place.</span></h2>
          <p>NEURON is being built to keep the context you create across supported AI tools organized, portable, and under your control.</p>
          <a href="/app/memory" className="text-link">See how memory is organized <Icon name="arrow-up-right" size={15} /></a>
        </div>
        <div className="memory-visual" aria-hidden="true">
          <div className="memory-visual-orbit orbit-a" />
          <div className="memory-visual-orbit orbit-b" />
          <div className="memory-visual-orbit orbit-c" />
          <div className="memory-visual-core"><Icon name="command" size={28} /></div>
          <span className="memory-node node-a"><Icon name="folder" size={15} /></span>
          <span className="memory-node node-b"><Icon name="layers" size={15} /></span>
          <span className="memory-node node-c"><Icon name="sparkles" size={15} /></span>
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
              <span className="workspace-icon workspace-icon-yellow"><Icon name="memory" size={19} /></span>
              <span className="quiet-tag">NOT SET UP</span>
            </div>
            <h3>Memory library</h3>
            <p>A clear, searchable home for the facts and context worth keeping.</p>
            <span className="card-link">Explore memory <Icon name="chevron-right" size={15} /></span>
          </a>
          <a className="workspace-card" href="/app/connections">
            <div className="workspace-card-top">
              <span className="workspace-icon workspace-icon-neutral"><Icon name="connections" size={19} /></span>
              <span className="quiet-tag">NOT CONNECTED</span>
            </div>
            <h3>AI connections</h3>
            <p>Choose which supported tools can contribute to or retrieve your memory.</p>
            <span className="card-link">View connections <Icon name="chevron-right" size={15} /></span>
          </a>
          <a className="workspace-card" href="/app/privacy">
            <div className="workspace-card-top">
              <span className="workspace-icon workspace-icon-neutral"><Icon name="shield" size={19} /></span>
              <span className="quiet-tag">REVIEW SETTINGS</span>
            </div>
            <h3>Privacy & ownership</h3>
            <p>Understand the trust boundaries and the controls being built for you.</p>
            <span className="card-link">Explore privacy <Icon name="chevron-right" size={15} /></span>
          </a>
        </div>
      </section>

      <section className="lower-grid">
        <article className="panel activity-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">LATEST UPDATES</p><h2>Recent activity</h2></div>
            <span className="panel-icon"><Icon name="activity" size={17} /></span>
          </div>
          <EmptyState
            icon="clock"
            title="Nothing to show just yet"
            description="When memories are captured or updated, you'll see a clear history here."
          />
        </article>
        <article className="panel status-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">SYSTEM STATUS</p><h2>Foundation status</h2></div>
            <span className="panel-icon"><Icon name="info" size={17} /></span>
          </div>
          <div className="status-list">
            <div className="status-row"><span>Application API</span><span className={`status-value ${apiState}`}><StatusDot tone={apiState === "online" ? "success" : apiState === "offline" ? "warning" : "muted"} />{apiState === "online" ? "Reachable" : apiState === "offline" ? "Unavailable" : "Checking"}</span></div>
            <div className="status-row"><span>Local memory storage</span><span className="status-value"><StatusDot />Not connected</span></div>
            <div className="status-row"><span>Assistant integrations</span><span className="status-value"><StatusDot />Not connected</span></div>
            <div className="status-row"><span>Encrypted sync</span><span className="status-value"><StatusDot />Not available yet</span></div>
          </div>
          <p className="status-footnote">Statuses describe the current development build, not a production security certification.</p>
        </article>
      </section>
    </>
  );
}

function MemoryPage() {
  return (
    <>
      <PageHeading
        eyebrow="YOUR KNOWLEDGE"
        title="Memory"
        description="A structured home for the details, decisions, and context you choose to keep."
        action={<button className="button button-primary" type="button" disabled title="Memory capture will be enabled after local storage is implemented"><Icon name="plus" size={16} /> Add memory</button>}
      />
      <div className="memory-toolbar">
        <label className="search-field">
          <Icon name="search" size={17} />
          <input type="search" placeholder="Search your memories" disabled aria-label="Search memories (not available yet)" />
        </label>
        <button className="button button-secondary" type="button" disabled>All categories <span className="chevron-down">⌄</span></button>
      </div>
      <div className="page-notice">
        <span className="notice-icon"><Icon name="info" size={17} /></span>
        <p><strong>Memory storage is the next implementation milestone.</strong> This screen is the production UI foundation; memory records, search, editing, and review will be connected to the local repository as it is implemented.</p>
      </div>
      <div className="memory-empty-panel">
        <EmptyState
          icon="layers"
          title="Your memory library is ready"
          description="When local memory storage is connected, your saved preferences, project knowledge, decisions, and other useful context will appear here."
          note="No memories are stored by this preview screen."
        />
      </div>
      <div className="memory-type-grid">
        <div className="memory-type"><span className="type-swatch swatch-yellow" /><div><strong>Preferences</strong><p>How you like to work and communicate</p></div></div>
        <div className="memory-type"><span className="type-swatch swatch-lilac" /><div><strong>Projects</strong><p>Architecture, decisions, and next steps</p></div></div>
        <div className="memory-type"><span className="type-swatch swatch-green" /><div><strong>Knowledge</strong><p>Useful facts and information</p></div></div>
        <div className="memory-type"><span className="type-swatch swatch-blue" /><div><strong>People & context</strong><p>Relationships and relevant details</p></div></div>
      </div>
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
        <span className="notice-icon"><Icon name="info" size={17} /></span>
        <p><strong>No assistant integrations are connected.</strong> Provider adapters and their permission flows are not implemented in this build. We will only show a connection as available after its capabilities have been verified.</p>
      </div>
      <section className="capability-intro">
        <div><span className="capability-mark"><Icon name="connections" size={21} /></span></div>
        <div><h2>One connection can have different capabilities.</h2><p>NEURON will show capture and context retrieval separately, so you know exactly what each integration can do.</p></div>
      </section>
      <div className="capability-grid">
        <article className="capability-card"><span className="capability-icon"><Icon name="download" size={18} /></span><h3>Capture information</h3><p>Receive selected or supported conversation information with permission.</p><span className="capability-state">Not available yet</span></article>
        <article className="capability-card"><span className="capability-icon"><Icon name="search" size={18} /></span><h3>Retrieve context</h3><p>Provide relevant memory to an assistant when an authorized request is made.</p><span className="capability-state">Not available yet</span></article>
        <article className="capability-card"><span className="capability-icon"><Icon name="activity" size={18} /></span><h3>Background activity</h3><p>Understand when an integration is active, paused, or needs attention.</p><span className="capability-state">Not available yet</span></article>
      </div>
      <div className="memory-empty-panel compact-empty">
        <EmptyState icon="connections" title="Your connected tools will appear here" description="Connection setup will become available when a supported provider adapter is ready." />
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
        <div className="privacy-hero-icon"><Icon name="shield" size={24} /></div>
        <div><p className="eyebrow">A PRINCIPLE, NOT A BADGE</p><h2>Your memory should stay yours.</h2><p>NEURON is being designed around user ownership, narrow permissions, and transparent data handling.</p></div>
      </div>
      <div className="privacy-grid">
        <article className="privacy-card">
          <span className="privacy-card-icon"><Icon name="lock" size={19} /></span>
          <h3>Vault protection</h3>
          <p>Local encryption and encrypted synchronization require implementation and security review before they can be represented as active.</p>
          <span className="plain-state">Not configured in this build</span>
        </article>
        <article className="privacy-card">
          <span className="privacy-card-icon"><Icon name="command" size={19} /></span>
          <h3>Device access</h3>
          <p>Device enrollment, session management, and key recovery are not connected yet.</p>
          <span className="plain-state">Not available yet</span>
        </article>
        <article className="privacy-card">
          <span className="privacy-card-icon"><Icon name="download" size={19} /></span>
          <h3>Export & deletion</h3>
          <p>Portable export and verified deletion workflows will be available after persistent memory storage is implemented.</p>
          <span className="plain-state">Not available yet</span>
        </article>
      </div>
      <section className="trust-boundary">
        <div className="trust-boundary-heading"><Icon name="info" size={18} /><h2>Understand the trust boundary</h2></div>
        <p>Encrypted storage can protect information at rest. When you explicitly send memory context to an AI provider, that provider receives the information needed to answer your request and handles it under its own policies.</p>
        <p>NEURON will make these sharing decisions visible and permission-controlled. This preview does not yet implement encryption, provider access, or permission management.</p>
      </section>
    </>
  );
}

export { OverviewPage, MemoryPage, ConnectionsPage, PrivacyPage };
