import { Icon } from "../components/ui";

const promises = [
  {
    icon: "lock",
    title: "Stays on your device",
    body: "Your memory is stored with you. NEURON is being built so the copy in the cloud holds unreadable data, not your words."
  },
  {
    icon: "shield",
    title: "Under your control",
    body: "You can look at every memory, correct it, export it, limit which assistant may see it, and delete it."
  },
  {
    icon: "eye",
    title: "What a provider can see",
    body: "When you send context to an assistant, that assistant receives it and handles it under its own rules. Encryption cannot hide what you deliberately share."
  }
] as const;

const steps = [
  {
    icon: "user",
    title: "Create your memory space",
    body: "Set up your account and the recovery details that keep it yours."
  },
  {
    icon: "plug",
    title: "Connect an assistant",
    body: "Choose a supported assistant and review exactly what it can do."
  },
  {
    icon: "shield",
    title: "Choose your privacy defaults",
    body: "Pick how much should be captured automatically, and what may be shared."
  }
] as const;

export default function WelcomePage() {
  return (
    <main className="welcome-page">
      <header className="welcome-nav">
        <a className="brand" href="/" aria-label="NEURON home">
          <span className="brand-mark">
            <Icon name="command" size={18} />
          </span>
          <span className="brand-name">
            neuron<span>.</span>
          </span>
        </a>
        <a className="button button-quiet" href="/app">
          Skip to preview
        </a>
      </header>

      <section className="welcome-hero">
        <div className="welcome-copy">
          <p className="eyebrow">ONE MEMORY. EVERY INTELLIGENCE.</p>
          <h1>
            Your assistants can share context,
            <span> without you repeating yourself.</span>
          </h1>
          <p className="welcome-lede">
            NEURON keeps the knowledge, preferences and project details you build across AI tools in
            one place you control — so a different assistant can pick up where you left off.
          </p>
          <div className="welcome-actions">
            <a className="button button-primary" href="/setup">
              Set up NEURON <Icon name="arrow-right" size={16} />
            </a>
            <a className="button button-secondary" href="/app">
              Look around first
            </a>
          </div>
          <p className="welcome-note">
            <Icon name="info" size={14} />
            Setup takes about two minutes. You can stop at any point and come back later.
          </p>
        </div>

        <aside className="welcome-panel" aria-label="What NEURON promises you">
          <div className="welcome-panel-heading">
            <span className="welcome-panel-mark">
              <Icon name="shield" size={17} />
            </span>
            <h2>The promise behind this</h2>
          </div>
          <ul className="welcome-promise-list">
            {promises.map((promise) => (
              <li key={promise.title}>
                <span className="welcome-promise-icon">
                  <Icon name={promise.icon} size={16} />
                </span>
                <div>
                  <strong>{promise.title}</strong>
                  <p>{promise.body}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="welcome-panel-foot">
            NEURON cannot capture a conversation a provider does not let it see, and it will never
            show a connection as working before that has been verified.
          </p>
        </aside>
      </section>

      <section className="welcome-steps" aria-labelledby="welcome-steps-title">
        <p className="eyebrow" id="welcome-steps-title">
          WHAT HAPPENS WHEN YOU SET UP
        </p>
        <ol className="welcome-step-list">
          {steps.map((step, index) => (
            <li key={step.title}>
              <span className="welcome-step-number">{index + 1}</span>
              <span className="welcome-step-icon">
                <Icon name={step.icon} size={17} />
              </span>
              <div>
                <strong>{step.title}</strong>
                <p>{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <footer className="welcome-footer">
        <span>NEURON · Early development preview</span>
        <span>Setup does not yet create a live account.</span>
      </footer>
    </main>
  );
}
