import { useEffect, useState } from "react";

type ApiState = "checking" | "online" | "offline";

export default function App() {
  const [apiState, setApiState] = useState<ApiState>("checking");

  useEffect(() => {
    let active = true;

    fetch("/health")
      .then((response) => {
        if (!response.ok) throw new Error("API health check failed");
        return response.json();
      })
      .then(() => {
        if (active) setApiState("online");
      })
      .catch(() => {
        if (active) setApiState("offline");
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="NEURON home">
          <span className="brand-mark">N</span>
          <span>neuron<span className="brand-period">.</span></span>
        </a>

        <div className="nav-label">WORKSPACE</div>
        <nav className="navigation" aria-label="Main navigation">
          <a className="nav-item active" href="#overview">
            <span className="nav-icon">◫</span>
            Overview
          </a>
          <a className="nav-item disabled" href="#memory" aria-disabled="true">
            <span className="nav-icon">◈</span>
            Memory
            <span className="nav-soon">Soon</span>
          </a>
          <a className="nav-item disabled" href="#connections" aria-disabled="true">
            <span className="nav-icon">⌘</span>
            Connections
            <span className="nav-soon">Soon</span>
          </a>
          <a className="nav-item disabled" href="#activity" aria-disabled="true">
            <span className="nav-icon">↗</span>
            Activity
            <span className="nav-soon">Soon</span>
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-note">
            <span className="privacy-icon">◉</span>
            <div>
              <strong>Privacy by design</strong>
              <p>Your memory belongs to you.</p>
            </div>
          </div>
          <div className="sidebar-version">NEURON · FOUNDATION 0.1</div>
        </div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> Overview</div>
          <div className="topbar-right">
            <span className={`api-indicator ${apiState}`}>
              <span className="status-dot" />
              {apiState === "online" ? "API operational" : apiState === "offline" ? "API offline" : "Checking API"}
            </span>
            <div className="avatar" aria-label="Local preview account">N</div>
          </div>
        </header>

        <section className="welcome-section">
          <div>
            <div className="eyebrow">YOUR PERSONAL AI MEMORY</div>
            <h1>One memory.<br /><span>Every intelligence.</span></h1>
            <p className="welcome-copy">
              A shared memory layer for the AI assistants you use. Keep your
              projects, preferences and knowledge connected — and keep ownership
              where it belongs.
            </p>
          </div>
          <div className="orbit-art" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="orbit-core">N</div>
            <span className="orbit-node node-one" />
            <span className="orbit-node node-two" />
            <span className="orbit-node node-three" />
          </div>
        </section>

        <section className="stats-grid" aria-label="Memory statistics">
          <article className="stat-card">
            <div className="stat-label">MEMORIES</div>
            <div className="stat-value">0</div>
            <div className="stat-foot">Nothing captured yet</div>
          </article>
          <article className="stat-card">
            <div className="stat-label">CONNECTED ASSISTANTS</div>
            <div className="stat-value">0</div>
            <div className="stat-foot">No providers connected</div>
          </article>
          <article className="stat-card">
            <div className="stat-label">PROJECTS</div>
            <div className="stat-value">0</div>
            <div className="stat-foot">Your project knowledge, in one place</div>
          </article>
        </section>

        <section className="content-grid">
          <article className="setup-card">
            <div className="card-heading">
              <div>
                <div className="eyebrow">GET STARTED</div>
                <h2>Your memory starts here.</h2>
              </div>
              <span className="step-count">01 / 03</span>
            </div>
            <p>
              NEURON's foundation is being built. The first milestone is a
              detailed memory engine that can carry a project from one assistant
              to another.
            </p>
            <div className="setup-progress"><span /></div>
            <div className="setup-footer">
              <span>Foundation in progress</span>
              <span className="status-pill">Not connected</span>
            </div>
          </article>

          <article className="principles-card">
            <div className="eyebrow">BUILT AROUND YOU</div>
            <div className="principle-row">
              <span className="principle-icon">◇</span>
              <div><strong>Your memory, your ownership</strong><p>Portable and exportable by design.</p></div>
            </div>
            <div className="principle-row">
              <span className="principle-icon">⌑</span>
              <div><strong>Private by architecture</strong><p>Trusted-client processing is the target.</p></div>
            </div>
            <div className="principle-row">
              <span className="principle-icon">↗</span>
              <div><strong>Independent of providers</strong><p>One context layer across supported AI tools.</p></div>
            </div>
          </article>
        </section>

        <footer className="page-footer">
          <span>NEURON is in active development.</span>
          <a href="https://github.com/nhprince/neuron" target="_blank" rel="noreferrer">View project on GitHub ↗</a>
        </footer>
      </main>
    </div>
  );
}
