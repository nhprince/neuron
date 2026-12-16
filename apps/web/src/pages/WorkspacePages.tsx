import { useEffect, useState } from "react";
import type { MemoryItem } from "@neuron/contracts";
import { getOverview, getProjects, type CloudOverview, type CloudProject } from "../cloud";
import { EmptyState, Icon, PageHeading, StatusDot } from "../components/ui";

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

function shortDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
}

function MemoryRow({ memory }: { memory: MemoryItem }) {
  return (
    <li className="activity-item">
      <span className="activity-dot" aria-hidden="true" />
      <div>
        <strong>{memory.title}</strong>
        <span>
          {kindLabels[memory.kind] ?? memory.kind} · {memory.lifecycle} ·{" "}
          {shortDate(memory.updatedAt)}
        </span>
      </div>
    </li>
  );
}

function OverviewPage() {
  const [overview, setOverview] = useState<CloudOverview | null>(null);
  const [projects, setProjects] = useState<CloudProject[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([getOverview(), getProjects()])
      .then(([overviewResult, projectResult]) => {
        if (!active) return;
        setOverview(overviewResult);
        setProjects(projectResult.projects);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <EmptyState
        icon="alert"
        title="Your cloud workspace could not be loaded"
        description="Check the API connection and try again."
      />
    );
  }
  if (!overview) {
    return (
      <EmptyState
        icon="clock"
        title="Loading your memory"
        description="Reading your cloud workspace."
      />
    );
  }

  return (
    <>
      <PageHeading
        eyebrow="YOUR CLOUD MEMORY"
        title="A little more continuity."
        description="Your projects, decisions, and context—available across supported assistants."
        action={
          <a className="button button-primary" href="/app/memory">
            Explore memory <Icon name="arrow-right" size={16} />
          </a>
        }
      />

      <section className="metric-grid" aria-label="Workspace summary">
        <article className="metric-card">
          <span>Cloud memories</span>
          <strong>{overview.memoryCount}</strong>
          <small>{overview.candidateCount} waiting for review</small>
        </article>
        <article className="metric-card">
          <span>Projects</span>
          <strong>{overview.projectCount}</strong>
          <small>Shared across assistants</small>
        </article>
        <article className="metric-card">
          <span>Connectors</span>
          <strong>{overview.connectorCount}</strong>
          <small>Registered memory integrations</small>
        </article>
        <article className="metric-card">
          <span>Extraction</span>
          <strong>{overview.pendingExtractionJobs}</strong>
          <small>
            {overview.failedExtractionJobs > 0
              ? `${overview.failedExtractionJobs} needs attention`
              : "Processing normally"}
          </small>
        </article>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PROJECTS</p>
            <h2>Continue where you left off</h2>
          </div>
          <span className="section-caption">Built from your actual cloud memory</span>
        </div>
        {projects.length === 0 ? (
          <EmptyState
            icon="folder"
            title="No projects yet"
            description="Use a supported assistant in a workspace. NEURON will create the project from its connector evidence."
          />
        ) : (
          <div className="project-grid">
            {projects.map((project) => (
              <a
                className="project-card"
                key={project.id}
                href={`/app/projects/${encodeURIComponent(project.id)}`}
              >
                <div className="project-card-top">
                  <span className="workspace-icon workspace-icon-yellow">
                    <Icon name="folder" size={18} />
                  </span>
                  <span className="quiet-tag">{project.memoryCount} MEMORIES</span>
                </div>
                <h3>{project.name}</h3>
                <p>
                  {project.summary ??
                    project.workspacePath ??
                    project.repositoryUri ??
                    "Project memory dossier"}
                </p>
                <span className="card-link">
                  Open project <Icon name="arrow-up-right" size={14} />
                </span>
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="lower-grid">
        <article className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">RECENT MEMORIES</p>
              <h2>What NEURON learned</h2>
            </div>
            <a className="text-link" href="/app/memory">
              View all <Icon name="arrow-up-right" size={14} />
            </a>
          </div>
          {overview.recentMemories.length === 0 ? (
            <EmptyState
              icon="memory"
              title="No memories yet"
              description="Start a conversation in a supported assistant and NEURON will capture the durable details."
            />
          ) : (
            <ul className="activity-list">
              {overview.recentMemories.map((memory) => (
                <MemoryRow key={memory.id} memory={memory} />
              ))}
            </ul>
          )}
        </article>

        <article className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">CONTEXT ACTIVITY</p>
              <h2>Shared with assistants</h2>
            </div>
            <span className="status-value online">
              <StatusDot tone="success" /> Live
            </span>
          </div>
          {overview.recentDeliveries.length === 0 ? (
            <EmptyState
              icon="activity"
              title="No context delivered yet"
              description="When an assistant receives NEURON context, the delivery appears here with its memory IDs and size."
            />
          ) : (
            <ul className="activity-list">
              {overview.recentDeliveries.map((delivery) => (
                <li className="activity-item" key={delivery.id}>
                  <span className="activity-dot" aria-hidden="true" />
                  <div>
                    <strong>{delivery.query}</strong>
                    <span>
                      {delivery.memoryIds.length} memories · {delivery.recentSourceIds.length}{" "}
                      sources · ~{delivery.estimatedTokens} tokens · {shortDate(delivery.createdAt)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>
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
            NEURON stores your canonical memory in the cloud and processes it there to provide
            extraction, retrieval, backup, and context delivery.
          </p>
        </div>
      </div>
      <div className="privacy-grid">
        <article className="privacy-card">
          <span className="privacy-card-icon">
            <Icon name="layers" size={19} />
          </span>
          <h3>Cloud processing</h3>
          <p>
            The initial managed cloud can technically process plaintext memory. NEURON does not
            claim E2EE or zero knowledge.
          </p>
          <span className="plain-state">Clearly disclosed</span>
        </article>
        <article className="privacy-card">
          <span className="privacy-card-icon">
            <Icon name="lock" size={19} />
          </span>
          <h3>Scoped access</h3>
          <p>
            Dashboard sessions and connector credentials are scoped, revocable, and never used
            interchangeably.
          </p>
          <span className="plain-state">Capture and retrieval are separate</span>
        </article>
        <article className="privacy-card">
          <span className="privacy-card-icon">
            <Icon name="download" size={19} />
          </span>
          <h3>Backup & export</h3>
          <p>
            Download an open JSON backup of raw sources, projects, memories, revisions, evidence,
            and delivery history. Sessions, OAuth tokens, and connector secret hashes are excluded.
          </p>
          <a className="button button-secondary" href="/v1/backup" download>
            <Icon name="download" size={15} /> Download backup
          </a>
        </article>
      </div>
      <section className="trust-boundary">
        <div className="trust-boundary-heading">
          <Icon name="info" size={18} />
          <h2>Understand the trust boundary</h2>
        </div>
        <p>
          When you intentionally send context to an AI provider, that provider receives the selected
          plaintext context and handles it under its own policies. NEURON only includes relevant
          memories within your requested scope.
        </p>
      </section>
    </>
  );
}

export { OverviewPage, PrivacyPage };
