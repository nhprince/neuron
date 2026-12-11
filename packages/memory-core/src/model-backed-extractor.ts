import {
  memoryCandidateSchema,
  type CloudProjectHint,
  type MemoryCandidateRecord
} from "@neuron/contracts";
import type { MemoryCandidate, MemoryExtractionInput, MemoryExtractor } from "./extraction.js";

export interface MemoryModelInput extends MemoryExtractionInput {
  projectHint?: CloudProjectHint;
}

/** Provider-neutral structured inference boundary implemented by a runtime adapter. */
export interface MemoryModelGateway {
  extractMemories(input: MemoryModelInput): Promise<MemoryCandidate[]>;
}

export interface ModelBackedExtractorOptions {
  projectHint?: CloudProjectHint;
}

/** Applies evidence/provenance-independent project policy around a model gateway. */
export class ModelBackedMemoryExtractor implements MemoryExtractor {
  private readonly projectHint: CloudProjectHint | undefined;

  constructor(
    private readonly gateway: MemoryModelGateway,
    options: ModelBackedExtractorOptions = {}
  ) {
    this.projectHint = options.projectHint;
  }

  async extract(input: MemoryExtractionInput): Promise<MemoryCandidate[]> {
    const candidates = await this.gateway.extractMemories({
      ...input,
      ...(this.projectHint ? { projectHint: this.projectHint } : {})
    });
    return candidates.map((candidate) => this.applyProjectPolicy(candidate, input));
  }

  private applyProjectPolicy(
    candidate: MemoryCandidateRecord,
    input: MemoryExtractionInput
  ): MemoryCandidate {
    if (this.projectHint?.projectId) {
      return memoryCandidateSchema.parse({
        ...candidate,
        scope: { type: "project", projectId: this.projectHint.projectId }
      });
    }

    if (candidate.scope.type === "project") {
      const projectId = candidate.scope.projectId;
      const knownProject = input.existingMemories.some(
        (memory) => memory.scope.type === "project" && memory.scope.projectId === projectId
      );
      if (!knownProject) {
        // Unknown model-selected projects are not created implicitly. Global
        // review is safer than contaminating a different project's dossier.
        return memoryCandidateSchema.parse({ ...candidate, scope: { type: "global" } });
      }
    }
    return memoryCandidateSchema.parse(candidate);
  }
}
