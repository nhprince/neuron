import { useEffect, useState } from "react";
import type { MemoryItem } from "@neuron/contracts";
import { getProjectDossier, type ProjectDossierResponse } from "../cloud";
import { EmptyState, Icon, PageHeading } from "../components/ui";

const sections = [
  ["overview", "Overview"],
  ["features", "Features"],
  ["architecture", "Architecture"],
  ["technologies", "Technologies"],
  ["decisions", "Decisions"],
  ["constraints", "Constraints"],
  ["currentStatus", "Current status"],
  ["milestones", "Milestones"],
  ["risks", "Risks"],
  ["openQuestions", "Open questions"],
  ["nextSteps", "Next steps"]
] as const;

function DossierItems({ items }: { items: MemoryItem[] }) {
  return (
    <div className="dossier-item-list">
      {items.map((memory) => (
        <article className="dossier-item" key={memory.id}>
          <div className="dossier-item-heading">
            <strong>{memory.title}</strong>
            <span className="quiet-tag">{memory.lifecycle}</span>
          </div>
          <p>{memory.content}</p>
          <small>
            {memory.epistemicStatus} · {Math.round(memory.confidence * 100)}% confidence ·{" "}
            {memory.sourceRefs.length} source{memory.sourceRefs.length === 1 ? "" : "s"}
          </small>
        </article>
      ))}
    </div>
  );
}

export default function ProjectDossierPage({ projectId }: { projectId: string }) {
  const [result, setResult] = useState<ProjectDossierResponse | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void getProjectDossier(projectId)
      .then((response) => {
        if (active) setResult(response);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  if (error) {
    return (
      <EmptyState
        icon="alert"
        title="Project dossier could not be loaded"
        description="The project may not exist in this account, or the cloud API is unavailable."
      />
    );
  }
  if (!result) {
    return (
      <EmptyState
        icon="clock"
        title="Loading project dossier"
        description="Assembling project memory from the cloud."
      />
    );
  }

  const { project, dossier } = result;
  return (
    <>
      <a className="text-link" href="/app">
        <Icon name="arrow-left" size={15} /> Back to overview
      </a>
      <PageHeading
        eyebrow="PROJECT DOSSIER"
        title={project.name}
        description={
          project.summary ?? "A living view of the project built from source-backed memories."
        }
        action={<span className="quiet-tag">{dossier.sourceMemoryCount} SOURCE MEMORIES</span>}
      />
      <div className="dossier-meta">
        <span>
          Generated{" "}
          {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
            new Date(dossier.generatedAt)
          )}
        </span>
        {project.repositoryUri ? <span>{project.repositoryUri}</span> : null}
      </div>
      <div className="dossier-grid">
        {sections.map(([key, label]) => {
          const items = dossier[key];
          return (
            <section className="dossier-section" key={key}>
              <div className="dossier-section-heading">
                <h2>{label}</h2>
                <span>{items.length}</span>
              </div>
              {items.length === 0 ? (
                <p className="dossier-empty">No source-backed details in this section yet.</p>
              ) : (
                <DossierItems items={items} />
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
