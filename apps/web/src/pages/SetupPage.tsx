import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/ui";

type Step = 1 | 2 | 3 | 4;
type PrivacyDefault = "ask" | "balanced" | "automatic";

const STEP_LABELS = ["Memory space", "Connect an assistant", "Privacy defaults"] as const;

const privacyOptions: {
  value: PrivacyDefault;
  title: string;
  body: string;
  note: string;
}[] = [
  {
    value: "ask",
    title: "Ask me before storing anything new",
    body: "Every candidate memory waits for your approval before it becomes useful.",
    note: "Slowest to get going, but nothing is stored without you."
  },
  {
    value: "balanced",
    title: "Store clear facts, ask about the rest",
    body: "Facts you stated plainly are stored automatically. Anything uncertain or personal is held for review.",
    note: "Recommended. Keeps setup low-effort without guessing about sensitive things."
  },
  {
    value: "automatic",
    title: "Store everything NEURON understands",
    body: "Automatic capture stays on for everything a supported assistant exposes.",
    note: "Only sensible once you have reviewed what an assistant can actually see."
  }
];

const capabilityLegend = [
  {
    label: "Captures conversations",
    body: "The assistant can pass messages to NEURON for you to keep."
  },
  {
    label: "Can provide memory context",
    body: "The assistant can ask NEURON for relevant context when you want it."
  },
  {
    label: "Supports background operation",
    body: "Capture can happen without you starting it each time."
  },
  {
    label: "Requires an explicit action",
    body: "Something only works when you ask for it — it is never automatic."
  }
];

const illustrativeProviders = [
  {
    name: "An assistant you use for coding",
    capabilities: ["Can provide memory context", "Requires an explicit action"]
  },
  {
    name: "An assistant you use for writing",
    capabilities: ["Captures conversations", "Can provide memory context"]
  },
  { name: "An assistant you use for research", capabilities: ["Requires an explicit action"] }
];

export default function SetupPage() {
  const [step, setStep] = useState<Step>(1);
  const [recoveryAcknowledged, setRecoveryAcknowledged] = useState(false);
  const [privacyDefault, setPrivacyDefault] = useState<PrivacyDefault>("balanced");
  const [requireExplicitRequest, setRequireExplicitRequest] = useState(true);
  const [backgroundCapture, setBackgroundCapture] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // The summary only exists after the render that sets `error`, so focus must move
  // in an effect rather than inside fail(). Keyboard and screen-reader users would
  // otherwise be left wherever they were.
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  function fail(message: string) {
    setError(message);
  }

  function goForward() {
    if (step === 1 && !recoveryAcknowledged) {
      fail("Confirm that you understand what happens if your recovery phrase is lost.");
      return;
    }
    setError(null);
    setStep((current) => (current < 4 ? ((current + 1) as Step) : current));
  }

  function goBack() {
    setError(null);
    setStep((current) => (current > 1 ? ((current - 1) as Step) : current));
  }

  const canSkip = step < 4;

  return (
    <main className="setup-page">
      <header className="setup-topbar">
        <a className="brand" href="/welcome" aria-label="NEURON welcome">
          <span className="brand-mark">
            <Icon name="command" size={18} />
          </span>
          <span className="brand-name">
            neuron<span>.</span>
          </span>
        </a>
        <div className="setup-topbar-actions">
          {step > 1 && step < 4 ? (
            <button className="button button-quiet" type="button" onClick={goBack}>
              <Icon name="arrow-left" size={15} /> Back
            </button>
          ) : null}
          {canSkip ? (
            <a className="button button-quiet" href="/app">
              Skip setup
            </a>
          ) : null}
        </div>
      </header>

      {step < 4 ? (
        <nav className="setup-progress" aria-label="Setup progress">
          <ol>
            {STEP_LABELS.map((label, index) => {
              const stepNumber = index + 1;
              const state =
                stepNumber === step ? "current" : stepNumber < step ? "done" : "upcoming";
              return (
                <li key={label} className={`setup-progress-step is-${state}`}>
                  <span className="setup-progress-marker" aria-hidden="true">
                    {state === "done" ? <Icon name="check" size={13} /> : stepNumber}
                  </span>
                  <span className="setup-progress-label">{label}</span>
                  {stepNumber === step ? <span className="sr-only">(current step)</span> : null}
                </li>
              );
            })}
          </ol>
          <p className="setup-progress-text">
            Step {step} of {STEP_LABELS.length}
          </p>
        </nav>
      ) : null}

      <div className="setup-body">
        {step < 4 ? (
          <p className="setup-preview-note">
            <span className="setup-preview-note-icon">
              <Icon name="info" size={16} />
            </span>
            <span>
              <strong>Preview of the setup flow.</strong> These screens show how setup will work. No
              account has been created, no encryption keys exist, and no assistant is connected.
            </span>
          </p>
        ) : null}

        {step === 1 ? (
          <section className="setup-card" aria-labelledby="step-1-title">
            <p className="eyebrow">STEP 1</p>
            <h1 id="step-1-title">Create your memory space</h1>
            <p className="setup-lede">
              Your memory space is the part of NEURON that holds what you want assistants to know.
              It belongs to you, and it is designed so the copy stored in the cloud cannot be read.
            </p>

            <div className="setup-explainer-grid">
              <article className="setup-explainer">
                <span className="setup-explainer-icon">
                  <Icon name="lock" size={18} />
                </span>
                <h2>Kept unreadable in the cloud</h2>
                <p>
                  Your memory is locked on this device before it is ever uploaded. NEURON does not
                  hold the key.
                </p>
              </article>
              <article className="setup-explainer">
                <span className="setup-explainer-icon">
                  <Icon name="key" size={18} />
                </span>
                <h2>Unlocked by your recovery phrase</h2>
                <p>
                  A recovery phrase is generated on this device. It is the only way back in if you
                  lose this device.
                </p>
              </article>
              <article className="setup-explainer">
                <span className="setup-explainer-icon">
                  <Icon name="shield" size={18} />
                </span>
                <h2>Separate from your password</h2>
                <p>
                  Resetting your account password does not recover your memory. The two are
                  deliberately independent.
                </p>
              </article>
            </div>

            <div className="setup-warning" role="note">
              <span className="setup-warning-icon">
                <Icon name="alert" size={20} />
              </span>
              <div>
                <h2>Understand this before you continue</h2>
                <p>
                  If you lose your recovery phrase and lose access to this device, your memory
                  cannot be recovered — not by NEURON, and not by anyone else. There is no backup
                  copy that can bring it back.
                </p>
              </div>
            </div>

            <div className="setup-field">
              <label className="setup-checkbox">
                <input
                  id="recovery-acknowledgement"
                  type="checkbox"
                  checked={recoveryAcknowledged}
                  onChange={(event) => {
                    setRecoveryAcknowledged(event.target.checked);
                    if (event.target.checked) setError(null);
                  }}
                />
                <span>
                  I understand that losing my recovery phrase means losing my memory, and I will
                  store it somewhere safe outside NEURON.
                </span>
              </label>
            </div>

            {error ? (
              <div
                className="setup-error"
                role="alert"
                tabIndex={-1}
                ref={errorRef}
                aria-labelledby="setup-error-title"
              >
                <h2 id="setup-error-title">There is a problem</h2>
                <ul>
                  <li>
                    <a
                      href="#recovery-acknowledgement"
                      onClick={(event) => {
                        event.preventDefault();
                        document.getElementById("recovery-acknowledgement")?.focus();
                      }}
                    >
                      {error}
                    </a>
                  </li>
                </ul>
              </div>
            ) : null}

            <p className="setup-status-note">
              <Icon name="info" size={14} />
              Account creation and key generation are not implemented in this build yet.
            </p>

            <div className="setup-actions">
              <button className="button button-primary" type="button" onClick={goForward}>
                Create my memory space <Icon name="arrow-right" size={16} />
              </button>
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="setup-card" aria-labelledby="step-2-title">
            <p className="eyebrow">STEP 2</p>
            <h1 id="step-2-title">Connect your first assistant</h1>
            <p className="setup-lede">
              NEURON only works with assistants that allow it. Each connection shows what it can and
              cannot do before you agree to anything.
            </p>

            <div className="setup-legend" aria-labelledby="capability-legend-title">
              <h2 id="capability-legend-title">What the capability labels mean</h2>
              <dl>
                {capabilityLegend.map((item) => (
                  <div key={item.label}>
                    <dt>{item.label}</dt>
                    <dd>{item.body}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <h2 className="setup-subheading">Assistants</h2>
            <p className="setup-status-note">
              <Icon name="info" size={14} />
              No supported assistant is available yet. Provider adapters and their permission flows
              have not been built, so nothing is shown as connected.
            </p>
            <ul className="setup-provider-list">
              {illustrativeProviders.map((provider) => (
                <li key={provider.name} className="setup-provider">
                  <div className="setup-provider-heading">
                    <span className="setup-provider-mark" aria-hidden="true">
                      <Icon name="connections" size={17} />
                    </span>
                    <div>
                      <strong>{provider.name}</strong>
                      <span className="setup-provider-flag">
                        Illustrative · capability not verified
                      </span>
                    </div>
                  </div>
                  <ul className="setup-provider-capabilities">
                    {provider.capabilities.map((capability) => (
                      <li key={capability}>{capability}</li>
                    ))}
                  </ul>
                  <button className="button button-secondary" type="button" disabled>
                    Connect <Icon name="arrow-right" size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <p className="setup-help-text">
              These are examples of how a connection will look. They are not real providers and no
              compatibility has been claimed or tested.
            </p>

            <div className="setup-actions">
              <button className="button button-primary" type="button" onClick={goForward}>
                Continue <Icon name="arrow-right" size={16} />
              </button>
              <a className="button button-quiet" href="/app/connections">
                See the connections screen
              </a>
            </div>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="setup-card" aria-labelledby="step-3-title">
            <p className="eyebrow">STEP 3</p>
            <h1 id="step-3-title">Choose your privacy defaults</h1>
            <p className="setup-lede">
              These set how NEURON behaves until you change them. You can revisit every choice
              later, and capture can always be paused.
            </p>

            <fieldset className="setup-radio-group">
              <legend>How much should be captured automatically?</legend>
              {privacyOptions.map((option) => (
                <label key={option.value} className="setup-radio">
                  <input
                    type="radio"
                    name="privacy-default"
                    value={option.value}
                    checked={privacyDefault === option.value}
                    onChange={() => {
                      setPrivacyDefault(option.value);
                      setError(null);
                    }}
                  />
                  <span className="setup-radio-copy">
                    <strong>{option.title}</strong>
                    <span>{option.body}</span>
                    <small>{option.note}</small>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="setup-toggles">
              <label className="setup-checkbox">
                <input
                  type="checkbox"
                  checked={requireExplicitRequest}
                  onChange={(event) => setRequireExplicitRequest(event.target.checked)}
                />
                <span>
                  <strong>Require an explicit request before an assistant receives context.</strong>
                  Keeps sharing deliberate. Uncheck it only once you trust an assistant's access.
                </span>
              </label>
              <label className="setup-checkbox">
                <input
                  type="checkbox"
                  checked={backgroundCapture}
                  onChange={(event) => setBackgroundCapture(event.target.checked)}
                />
                <span>
                  <strong>Allow background capture where an assistant supports it.</strong>
                  Assistants that need an explicit action are unaffected.
                </span>
              </label>
            </div>

            <p className="setup-status-note">
              <Icon name="info" size={14} />
              These choices are not stored yet. They are not applied to any memory or assistant.
            </p>

            <div className="setup-actions">
              <button className="button button-primary" type="button" onClick={goForward}>
                Finish setup <Icon name="arrow-right" size={16} />
              </button>
            </div>
          </section>
        ) : null}

        {step === 4 ? (
          <section className="setup-card" aria-labelledby="step-4-title">
            <p className="eyebrow">SETUP PREVIEWED</p>
            <h1 id="step-4-title">This is where setup would finish</h1>
            <p className="setup-lede">
              You have walked through the whole flow. Here is what was and was not created by doing
              so.
            </p>

            <div className="setup-summary">
              <h2>What your choices were</h2>
              <dl>
                <div>
                  <dt>Recovery risk</dt>
                  <dd>Acknowledged</dd>
                </div>
                <div>
                  <dt>Automatic capture</dt>
                  <dd>{privacyOptions.find((option) => option.value === privacyDefault)?.title}</dd>
                </div>
                <div>
                  <dt>Context without asking</dt>
                  <dd>
                    {requireExplicitRequest
                      ? "Requires an explicit request"
                      : "Sent as soon as you start a task"}
                  </dd>
                </div>
                <div>
                  <dt>Background capture</dt>
                  <dd>{backgroundCapture ? "Allowed where supported" : "Not allowed"}</dd>
                </div>
              </dl>
            </div>

            <div className="setup-warning" role="note">
              <span className="setup-warning-icon">
                <Icon name="alert" size={20} />
              </span>
              <div>
                <h2>Nothing was actually created</h2>
                <p>
                  No account, no encryption keys, no recovery phrase and no provider connection
                  exist. The preview records nothing. When the real setup is built, this screen will
                  say plainly what was stored and where.
                </p>
              </div>
            </div>

            <div className="setup-actions">
              <a className="button button-primary" href="/app">
                Open the workspace <Icon name="arrow-right" size={16} />
              </a>
              <button
                className="button button-quiet"
                type="button"
                onClick={() => {
                  setRecoveryAcknowledged(false);
                  setPrivacyDefault("balanced");
                  setRequireExplicitRequest(true);
                  setBackgroundCapture(false);
                  setError(null);
                  setStep(1);
                }}
              >
                Run the preview again
              </button>
            </div>
          </section>
        ) : null}
      </div>

      <footer className="welcome-footer">
        <span>NEURON · Early development preview</span>
        <span>Setup does not yet create a live account.</span>
      </footer>
    </main>
  );
}
