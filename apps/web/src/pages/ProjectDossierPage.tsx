import { useEffect, useState } from "react";
import type { MemoryItem, ContextRequest } from "@neuron/contracts";
import { buildContextPacket, buildProjectDossier } from "@neuron/memory-core";
import { memoryRepository } from "../data/memory-workspace";
import { EmptyState, Icon, PageHeading } from "../components/ui";

function dateLabel(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
}

function SectionEntries({
  title,
  subtitle,
  entries
}: {
  title: string;
  subtitle: string;
  entries: MemoryItem[];
}) {
  if (entries.length === 0) return null;

  return (
    <section className="dossier-section">
      <div className="dossier-section-heading">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <span>{entries.length}</span>
      </div>
      <div className="dossier-entry-list">
        {entries.map((item) => (
          <article className="dossier-entry" key={item.id}>
            <div className="dossier-entry-topline">
              <span className="dossier-entry-kind">{item.kind.replaceAll("_", " ")}</span>
              <span className={`dossier-evidence evidence-${item.epistemicStatus}`}>
                {item.epistemicStatus === "confirmed"
                  ? "Confirmed"
                  : item.epistemicStatus === "explicit"
                    ? "Source-backed"
                    : item.epistemicStatus}
              </span>
            </div>
            <h3>{item.title}</h3>
            <p>{item.content}</p>
            <div className="dossier-entry-foot">
              <span>
                {item.sourceRefs.length} source reference{item.sourceRefs.length === 1 ? "" : "s"}
              </span>
              <span>Updated {dateLabel(item.updatedAt)}</span>
              <span>v{item.version}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export default function ProjectDossierPage({ projectId }: { projectId: string }) {
  // Records are derived by ingesting a synthetic conversation through the real
  // engine, so the first render has to wait for that work rather than read a
  // hand-authored list.
  const [records, setRecords] = useState<MemoryItem[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    void memoryRepository
      .listMemories()
      .then((next) => {
        if (active) setRecords(next);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loadError) {
    return (
      <>
        <PageHeading
          eyebrow="PROJECT KNOWLEDGE"
          title="Project not found"
          description="There is no project dossier for this identifier in the current development preview."
          action={
            <a className="button button-secondary" href="/app/memory">
              Back to Memory
            </a>
          }
        />
        <EmptyState
          icon="alert"
          title="The preview dossier could not be loaded"
          description="The synthetic conversation could not be ingested by the preview engine."
          note="Reload the page to try again."
        />
      </>
    );
  }

  if (records === null) {
    return (
      <>
        <PageHeading
          eyebrow="PROJECT KNOWLEDGE"
          title="Loading dossier"
          description="Reading and deriving the project dossier from the preview conversation."
        />
        <EmptyState
          icon="clock"
          title="Deriving memories"
          description="Ingesting the synthetic conversation through the extraction pipeline."
        />
      </>
    );
  }

  const dossier = buildProjectDossier(projectId, records);
  const allSections = [
    ...dossier.overview,
    ...dossier.features,
    ...dossier.architecture,
    ...dossier.technologies,
    ...dossier.decisions,
    ...dossier.constraints,
    ...dossier.currentStatus,
    ...dossier.milestones,
    ...dossier.risks,
    ...dossier.openQuestions,
    ...dossier.nextSteps
  ];
  const latest = allSections.reduce<string | null>(
    (value, item) =>
      !value || Date.parse(item.updatedAt) > Date.parse(value) ? item.updatedAt : value,
    null
  );
  const projectTitle = projectId === "neuron" ? "NEURON" : projectId;
  const generatedAt = new Date().toISOString();
  const contextRequest: ContextRequest = {
    requestId: "demo-project-dossier-context",
    integrationId: "demo-preview",
    query:
      "NEURON architecture, security constraints, current implementation status, and next steps",
    projectId,
    allowedSensitivities: ["public", "personal"],
    includeInferred: false,
    maxTokens: 720,
    maxItems: 5,
    requestedAt: generatedAt
  };
  const contextPacket = buildContextPacket(contextRequest, records, generatedAt);

  if (dossier.sourceMemoryCount === 0) {
    return (
      <>
        <PageHeading
          eyebrow="PROJECT KNOWLEDGE"
          title="Project not found"
          description="There is no project dossier for this identifier in the current development preview."
          action={
            <a className="button button-secondary" href="/app/memory">
              Back to Memory
            </a>
          }
        />
        <EmptyState
          icon="folder"
          title="No project records found"
          description="Choose a project-scoped memory from the library to open its dossier."
        />
      </>
    );
  }

  const overviewText =
    dossier.overview[0]?.content ?? "This project does not have an overview memory yet.";
  const activeNextSteps = dossier.nextSteps.length;

  return (
    <>
      <PageHeading
        eyebrow="PROJECT KNOWLEDGE"
        title={projectTitle}
        description="A structured view of the decisions, architecture, constraints, and evolving state behind this project."
        action={
          <a className="button button-secondary" href="/app/memory">
            <Icon name="arrow-left" size={15} /> Back to Memory
          </a>
        }
      />

      <div className="dossier-preview-notice">
        <Icon name="info" size={16} />
        <div>
          <strong>Assembled from memories stored in this browser</strong>
          <p>
            This page groups the records that persist locally using NEURON's project-dossier and
            context-packing logic. It is unencrypted browser storage, and no context is sent to an
            assistant.
          </p>
        </div>
        <span>LOCAL · UNENCRYPTED</span>
      </div>

      <section className="dossier-hero">
        <div className="dossier-hero-copy">
          <div className="dossier-project-label">
            <span className="dossier-project-mark">
              <Icon name="folder" size={17} />
            </span>
            <span>PROJECT DOSSIER</span>
            <span className="dossier-project-dot">·</span>
            <span className="dossier-status">In active development</span>
          </div>
          <h2>
            {projectTitle}
            <span>.</span>
          </h2>
          <p>{overviewText}</p>
          <div className="dossier-hero-meta">
            <span>
              <Icon name="layers" size={14} /> {dossier.sourceMemoryCount} active source memories
            </span>
            <span>
              <Icon name="clock" size={14} /> Updated {latest ? dateLabel(latest) : "Not yet"}
            </span>
          </div>
        </div>
        <div className="dossier-hero-graphic" aria-hidden="true">
          <div className="dossier-graphic-ring ring-one" />
          <div className="dossier-graphic-ring ring-two" />
          <div className="dossier-graphic-core">
            <Icon name="command" size={27} />
          </div>
          <span className="dossier-graphic-node node-one">
            <Icon name="memory" size={14} />
          </span>
          <span className="dossier-graphic-node node-two">
            <Icon name="shield" size={14} />
          </span>
          <span className="dossier-graphic-node node-three">
            <Icon name="activity" size={14} />
          </span>
        </div>
      </section>

      <section className="dossier-metrics" aria-label="Project memory summary">
        <article>
          <span>Source memories</span>
          <strong>{dossier.sourceMemoryCount}</strong>
          <small>Active and usable records</small>
        </article>
        <article>
          <span>Architecture & stack</span>
          <strong>{dossier.architecture.length + dossier.technologies.length}</strong>
          <small>Technical foundation</small>
        </article>
        <article>
          <span>Decisions</span>
          <strong>{dossier.decisions.length}</strong>
          <small>Recorded product choices</small>
        </article>
        <article>
          <span>Next steps</span>
          <strong>{activeNextSteps}</strong>
          <small>Open implementation work</small>
        </article>
      </section>

      <div className="dossier-layout">
        <div className="dossier-main">
          <SectionEntries
            title="Features"
            subtitle="What the project is expected to do"
            entries={dossier.features}
          />
          <SectionEntries
            title="Architecture"
            subtitle="How the system is structured"
            entries={dossier.architecture}
          />
          <SectionEntries
            title="Technology stack"
            subtitle="The tools and platforms in use"
            entries={dossier.technologies}
          />
          <SectionEntries
            title="Decisions & constraints"
            subtitle="Choices made and boundaries the project must respect"
            entries={[...dossier.decisions, ...dossier.constraints]}
          />
          <SectionEntries
            title="Current status & milestones"
            subtitle="Where implementation stands and what has been completed"
            entries={[...dossier.currentStatus, ...dossier.milestones]}
          />
          <SectionEntries
            title="Risks & open questions"
            subtitle="Unresolved issues that need attention"
            entries={[...dossier.risks, ...dossier.openQuestions]}
          />
          <SectionEntries
            title="Next steps"
            subtitle="The work that should happen next"
            entries={dossier.nextSteps}
          />
        </div>

        <aside className="dossier-sidebar">
          <section className="dossier-side-card">
            <div className="dossier-side-heading">
              <h2>Project snapshot</h2>
              <Icon name="folder" size={16} />
            </div>
            <div className="dossier-snapshot-row">
              <span>Project ID</span>
              <strong>{projectId}</strong>
            </div>
            <div className="dossier-snapshot-row">
              <span>Memory model</span>
              <strong>Structured records</strong>
            </div>
            <div className="dossier-snapshot-row">
              <span>Source trace</span>
              <strong>Preserved</strong>
            </div>
            <div className="dossier-snapshot-row">
              <span>Generated</span>
              <strong>{dateLabel(generatedAt)}</strong>
            </div>
          </section>

          <section className="dossier-context-card">
            <div className="dossier-context-heading">
              <span>
                <Icon name="sparkles" size={17} />
              </span>
              <div>
                <h2>Context preview</h2>
                <p>What a relevant request could receive</p>
              </div>
            </div>
            <div className="dossier-context-badge">SIMULATED · NOT SENT</div>
            <div className="dossier-context-summary">
              <strong>{contextPacket.items.length} memories selected</strong>
              <span>~{contextPacket.estimatedTokens} estimated tokens</span>
            </div>
            <div className="dossier-context-items">
              {contextPacket.items.map((item) => (
                <div key={item.id}>
                  <span className="context-item-dot" />
                  <span>{item.title}</span>
                </div>
              ))}
            </div>
            {contextPacket.items.length === 0 ? (
              <p className="dossier-no-context">No eligible memories match this preview request.</p>
            ) : null}
            <p className="dossier-context-foot">
              Selection uses the existing relevance ranking, project scope, sensitivity defaults,
              and token budget. This preview does not make an external request.
            </p>
          </section>

          <section className="dossier-source-card">
            <span>
              <Icon name="shield" size={17} />
            </span>
            <div>
              <strong>Source-grounded, not invented</strong>
              <p>
                The dossier groups existing memory records. Empty sections stay empty rather than
                receiving generated assumptions.
              </p>
            </div>
          </section>
          <a className="button button-primary dossier-open-memory" href="/app/memory">
            Open Memory Library <Icon name="arrow-up-right" size={15} />
          </a>
        </aside>
      </div>
    </>
  );
}
