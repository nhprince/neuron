import { Brand, Icon } from "../components/ui";

export default function MarketingLanding() {
  return (
    <main className="marketing-page">
      <header className="marketing-nav">
        <Brand />
        <nav aria-label="Marketing navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#ownership">Ownership</a>
        </nav>
        <a className="button button-primary" href="/app">
          Open preview <Icon name="arrow-up-right" size={15} />
        </a>
      </header>
      <section className="marketing-hero">
        <div className="marketing-copy">
          <span className="marketing-eyebrow">
            <span /> PERSONAL MEMORY INFRASTRUCTURE
          </span>
          <h1>
            Your context
            <br />
            should <em>move with you.</em>
          </h1>
          <p>
            Keep the knowledge, preferences, and project details you build across AI tools in one
            personal memory space you control.
          </p>
          <div className="marketing-actions">
            <a className="button button-primary" href="/app">
              Explore NEURON <Icon name="arrow-right" size={16} />
            </a>
            <a className="button button-quiet" href="#how-it-works">
              See how it works
            </a>
          </div>
          <div className="marketing-proof">
            <span>
              <Icon name="shield" size={15} /> Built around ownership
            </span>
            <span>
              <Icon name="layers" size={15} /> Structured context
            </span>
          </div>
        </div>
        <div
          className="landing-visual"
          aria-label="Illustration of different knowledge sources organized into one memory space"
        >
          <div className="landing-orbit landing-orbit-one" />
          <div className="landing-orbit landing-orbit-two" />
          <div className="landing-card landing-card-one">
            <span className="landing-card-icon">
              <Icon name="folder" size={16} />
            </span>
            <div>
              <strong>Project decisions</strong>
              <small>Architecture · Next steps</small>
            </div>
          </div>
          <div className="landing-card landing-card-two">
            <span className="landing-card-icon">
              <Icon name="sparkles" size={16} />
            </span>
            <div>
              <strong>Working preferences</strong>
              <small>Style · Tools · Workflow</small>
            </div>
          </div>
          <div className="landing-card landing-card-three">
            <span className="landing-card-icon">
              <Icon name="layers" size={16} />
            </span>
            <div>
              <strong>Useful knowledge</strong>
              <small>Facts · Context · Ideas</small>
            </div>
          </div>
          <div className="landing-core">
            <span>
              <Icon name="command" size={29} />
            </span>
            <strong>NEURON</strong>
            <small>YOUR MEMORY SPACE</small>
          </div>
          <span className="landing-spark spark-one" />
          <span className="landing-spark spark-two" />
          <span className="landing-spark spark-three" />
        </div>
      </section>
      <section className="marketing-strip" id="how-it-works">
        <div>
          <span>01</span>
          <strong>Capture</strong>
          <p>Bring useful context together from supported sources.</p>
        </div>
        <div>
          <span>02</span>
          <strong>Organize</strong>
          <p>Keep memories, preferences, and projects structured.</p>
        </div>
        <div>
          <span>03</span>
          <strong>Retrieve</strong>
          <p>Share relevant context with tools you authorize.</p>
        </div>
      </section>
      <section className="marketing-bottom" id="ownership">
        <div>
          <p className="eyebrow">ONE MEMORY. EVERY INTELLIGENCE.</p>
          <h2>
            Your tools will change.
            <br />
            <span>Your knowledge can stay.</span>
          </h2>
        </div>
        <a className="button button-primary" href="/app">
          Explore the preview <Icon name="arrow-up-right" size={15} />
        </a>
      </section>
      <footer className="marketing-footer">
        <Brand />
        <span>A personal memory layer for the AI tools you use.</span>
        <span>Early development preview</span>
      </footer>
    </main>
  );
}
