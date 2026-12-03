import { useEffect, useState, type ReactNode } from "react";

type ApiState = "checking" | "online" | "offline";
type Page = "overview" | "memory" | "connections" | "privacy";
type IconName =
  | "overview"
  | "memory"
  | "connections"
  | "privacy"
  | "arrow-up-right"
  | "arrow-right"
  | "chevron-right"
  | "shield"
  | "sparkles"
  | "search"
  | "plus"
  | "more"
  | "clock"
  | "folder"
  | "layers"
  | "lock"
  | "download"
  | "external"
  | "menu"
  | "check"
  | "info"
  | "activity"
  | "settings"
  | "command";

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  const paths: Record<IconName, ReactNode> = {
    overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    memory: <><path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" /><path d="m4.5 8.2 7.5 4.3 7.5-4.3M12 12.5v8" /></>,
    connections: <><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="m8.2 10.8 7.5-3.6M8.2 13.2l7.5 3.6" /></>,
    privacy: <><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2.5" /></>,
    "arrow-up-right": <><path d="M7 17 17 7M7 7h10v10" /></>,
    "arrow-right": <><path d="M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5" /></>,
    "chevron-right": <path d="m9 18 6-6-6-6" />,
    shield: <><path d="M12 3 19 6v5.5c0 4.2-2.7 7.7-7 9.5-4.3-1.8-7-5.3-7-9.5V6l7-3Z" /><path d="m9 12 2 2 4-4" /></>,
    sparkles: <><path d="m12 3-1.1 5.2L6 10l4.9 1.8L12 17l1.1-5.2L18 10l-4.9-1.8L12 3Z" /><path d="m19 14-.6 2.4L16 17l2.4.6L19 20l.6-2.4L22 17l-2.4-.6L19 14ZM5 3l-.5 2L2.5 5.5l2 .5L5 8l.5-2 2-.5-2-.5L5 3Z" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
    folder: <><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z" /></>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    lock: <><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    download: <><path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4 17v3h16v-3" /></>,
    external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    check: <path d="m5 12 4.5 4.5L19 7" />,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5h.01" /></>,
    activity: <><path d="M3 12h4l2.5-6 5 12 2.5-6H21" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.1 1.9-1.8 1.8-2-1.1a7.7 7.7 0 0 1-1.7.7l-.6 2.2h-2.6l-.6-2.2a7.7 7.7 0 0 1-1.7-.7l-2 1.1-1.8-1.8 1.1-2a7.7 7.7 0 0 1-.7-1.7l-2.2-.6v-2.6l2.2-.6a7.7 7.7 0 0 1 .7-1.7l-1.1-2 1.8-1.8 2 1.1a7.7 7.7 0 0 1 1.7-.7l.6-2.2h2.6l.6 2.2a7.7 7.7 0 0 1 1.7.7l2-1.1 1.8 1.8-1.1 2a7.7 7.7 0 0 1 .7 1.7l2.2.6v2.6l-2.2.6a7.7 7.7 0 0 1-.6 1.7Z" /></>,
    command: <><path d="M9 7V5a2 2 0 1 0-2 2h10a2 2 0 1 0-2-2v14a2 2 0 1 0 2-2H7a2 2 0 1 0 2 2V7Z" /></>,
  };

  return <svg {...common}>{paths[name]}</svg>;
}

const navItems: { page: Page; label: string; icon: IconName }[] = [
  { page: "overview", label: "Overview", icon: "overview" },
  { page: "memory", label: "Memory", icon: "memory" },
  { page: "connections", label: "Connections", icon: "connections" },
  { page: "privacy", label: "Privacy", icon: "privacy" },
];

function pageFromPath(path: string): Page {
  if (path.startsWith("/app/memory")) return "memory";
  if (path.startsWith("/app/connections")) return "connections";
  if (path.startsWith("/app/privacy")) return "privacy";
  return "overview";
}

function Brand() {
  return (
    <a className="brand" href="/app" aria-label="NEURON overview">
      <span className="brand-mark"><Icon name="command" size={18} /></span>
      <span className="brand-name">neuron<span>.</span></span>
    </a>
  );
}

function StatusDot({ tone = "muted" }: { tone?: "muted" | "success" | "warning" }) {
  return <span className={`status-dot status-dot--${tone}`} aria-hidden="true" />;
}

function PageHeading({ eyebrow, title, description, action }: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {action ? <div className="page-heading-action">{action}</div> : null}
    </div>
  );
}

function EmptyState({ icon, title, description, note }: {
  icon: IconName;
  title: string;
  description: string;
  note?: string;
}) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon"><Icon name={icon} size={22} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      {note ? <span className="empty-state-note">{note}</span> : null}
    </div>
  );
}

function AppSidebar({ activePage }: { activePage: Page }) {
  return (
    <aside className="sidebar">
      <Brand />
      <div className="sidebar-group-label">WORKSPACE</div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {navItems.map((item) => (
          <a
            key={item.page}
            className={`nav-link ${activePage === item.page ? "is-active" : ""}`}
            href={item.page === "overview" ? "/app" : `/app/${item.page}`}
            aria-current={activePage === item.page ? "page" : undefined}
          >
            <Icon name={item.icon} size={18} />
            <span>{item.label}</span>
            {activePage === item.page ? <span className="nav-active-mark" /> : null}
          </a>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-trust">
          <span className="trust-icon"><Icon name="shield" size={17} /></span>
          <div>
            <strong>Your memory, your call.</strong>
            <p>Built around your ownership.</p>
          </div>
        </div>
        <div className="sidebar-meta">
          <span>NEURON</span>
          <span className="meta-separator">·</span>
          <span>EARLY ACCESS</span>
        </div>
      </div>
    </aside>
  );
}

function MobileNav({ activePage }: { activePage: Page }) {
  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      {navItems.map((item) => (
        <a
          key={item.page}
          className={`mobile-nav-link ${activePage === item.page ? "is-active" : ""}`}
          href={item.page === "overview" ? "/app" : `/app/${item.page}`}
          aria-current={activePage === item.page ? "page" : undefined}
        >
          <Icon name={item.icon} size={19} />
          <span>{item.label}</span>
        </a>
      ))}
    </nav>
  );
}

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

function AppShell() {
  const activePage = pageFromPath(window.location.pathname);
  const [apiState, setApiState] = useState<ApiState>("checking");
  const currentLabel = navItems.find((item) => item.page === activePage)?.label ?? "Overview";

  useEffect(() => {
    let active = true;
    fetch("/health")
      .then((response) => {
        if (!response.ok) throw new Error("API health check failed");
        return response.json();
      })
      .then(() => { if (active) setApiState("online"); })
      .catch(() => { if (active) setApiState("offline"); });
    return () => { active = false; };
  }, []);

  return (
    <div className="app-shell">
      <AppSidebar activePage={activePage} />
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><Icon name="chevron-right" size={13} /><strong>{currentLabel}</strong></div>
          <div className="topbar-actions">
            <div className={`api-status api-status--${apiState}`}><StatusDot tone={apiState === "online" ? "success" : apiState === "offline" ? "warning" : "muted"} /><span>{apiState === "online" ? "API reachable" : apiState === "offline" ? "API unavailable" : "Checking API"}</span></div>
            <button className="account-button" type="button" aria-label="Local preview account" title="Local preview account">P</button>
          </div>
        </header>
        <main className="page-content">
          {activePage === "overview" ? <OverviewPage apiState={apiState} /> : null}
          {activePage === "memory" ? <MemoryPage /> : null}
          {activePage === "connections" ? <ConnectionsPage /> : null}
          {activePage === "privacy" ? <PrivacyPage /> : null}
          <footer className="app-footer">
            <span>NEURON · Early development preview</span>
            <a href="https://github.com/nhprince/neuron" target="_blank" rel="noreferrer">View repository <Icon name="external" size={13} /></a>
          </footer>
        </main>
      </div>
      <MobileNav activePage={activePage} />
    </div>
  );
}

function MarketingLanding() {
  return (
    <main className="marketing-page">
      <header className="marketing-nav">
        <Brand />
        <nav aria-label="Marketing navigation"><a href="#how-it-works">How it works</a><a href="#ownership">Ownership</a></nav>
        <a className="button button-primary" href="/app">Open preview <Icon name="arrow-up-right" size={15} /></a>
      </header>
      <section className="marketing-hero">
        <div className="marketing-copy">
          <span className="marketing-eyebrow"><span /> PERSONAL MEMORY INFRASTRUCTURE</span>
          <h1>Your context<br />should <em>move with you.</em></h1>
          <p>Keep the knowledge, preferences, and project details you build across AI tools in one personal memory space you control.</p>
          <div className="marketing-actions"><a className="button button-primary" href="/app">Explore NEURON <Icon name="arrow-right" size={16} /></a><a className="button button-quiet" href="#how-it-works">See how it works</a></div>
          <div className="marketing-proof"><span><Icon name="shield" size={15} /> Built around ownership</span><span><Icon name="layers" size={15} /> Structured context</span></div>
        </div>
        <div className="landing-visual" aria-label="Illustration of different knowledge sources organized into one memory space">
          <div className="landing-orbit landing-orbit-one" />
          <div className="landing-orbit landing-orbit-two" />
          <div className="landing-card landing-card-one"><span className="landing-card-icon"><Icon name="folder" size={16} /></span><div><strong>Project decisions</strong><small>Architecture · Next steps</small></div></div>
          <div className="landing-card landing-card-two"><span className="landing-card-icon"><Icon name="sparkles" size={16} /></span><div><strong>Working preferences</strong><small>Style · Tools · Workflow</small></div></div>
          <div className="landing-card landing-card-three"><span className="landing-card-icon"><Icon name="layers" size={16} /></span><div><strong>Useful knowledge</strong><small>Facts · Context · Ideas</small></div></div>
          <div className="landing-core"><span><Icon name="command" size={29} /></span><strong>NEURON</strong><small>YOUR MEMORY SPACE</small></div>
          <span className="landing-spark spark-one" /><span className="landing-spark spark-two" /><span className="landing-spark spark-three" />
        </div>
      </section>
      <section className="marketing-strip" id="how-it-works">
        <div><span>01</span><strong>Capture</strong><p>Bring useful context together from supported sources.</p></div>
        <div><span>02</span><strong>Organize</strong><p>Keep memories, preferences, and projects structured.</p></div>
        <div><span>03</span><strong>Retrieve</strong><p>Share relevant context with tools you authorize.</p></div>
      </section>
      <section className="marketing-bottom" id="ownership">
        <div><p className="eyebrow">ONE MEMORY. EVERY INTELLIGENCE.</p><h2>Your tools will change.<br /><span>Your knowledge can stay.</span></h2></div>
        <a className="button button-primary" href="/app">Explore the preview <Icon name="arrow-up-right" size={15} /></a>
      </section>
      <footer className="marketing-footer"><Brand /><span>A personal memory layer for the AI tools you use.</span><span>Early development preview</span></footer>
    </main>
  );
}

export default function App() {
  const isAppRoute = window.location.pathname === "/app" || window.location.pathname.startsWith("/app/");
  return isAppRoute ? <AppShell /> : <MarketingLanding />;
}
