# NEURON — Memory Model and Lifecycle

**Status:** Proposed domain model  
**Goal:** Preserve detailed, evolving knowledge without turning every conversation token into a permanent fact.

## 1. Memory layers

### 1. Profile memory

Stable user context: preferred name, broad background, skills, preferences, communication preferences, and long-term goals. Sensitive categories require explicit policy and may be excluded by default.

### 2. Project memory

A living dossier for a project:

- Summary and problem being solved.
- Intended users and use cases.
- Features and functional requirements.
- Architecture and component responsibilities.
- Technology stack and versions when known.
- Data flows and integrations.
- Product and technical decisions.
- Constraints, dependencies, and trade-offs.
- Completed milestones and current status.
- Open questions, bugs, risks, and next steps.
- Relevant repositories, documents, and source references.

### 3. Semantic/knowledge memory

Reusable concepts, definitions, relationships, technical knowledge, and stable facts learned over time.

### 4. Episodic memory

Important events and discussions, with time, source, participants/providers where relevant, and outcome. This should not require indefinite raw transcript retention.

### 5. Temporary working context

Short-lived tasks, active debugging sessions, draft instructions, and immediate plans. Apply expiry/retention policies.

## 2. Source events and derived memory

Keep these concepts separate:

- **Source event:** normalized conversation message, tool result, document event, or explicit user input captured by an authorized adapter.
- **Evidence span:** the exact source portion that supports an extracted memory, or a stable encrypted reference to it.
- **Memory item:** a structured claim or piece of knowledge derived from evidence.
- **Dossier/summary:** a derived view assembled from memory items; it must not replace the underlying facts and evidence.
- **Context packet:** a temporary selection of memory items prepared for a specific assistant/task under a token budget.

Raw source retention should be configurable. A user may choose full encrypted source retention, selected excerpts, references only, or short retention. If source text expires, the system must mark dependent memories as having limited/audit-unavailable provenance rather than pretending the original source remains available.

## 3. Proposed memory record

Illustrative JSON only; the production schema requires versioning and validation.

```json
{
  "schema_version": "0.1",
  "id": "mem_opaque_id",
  "type": "project_fact",
  "scope": {
    "kind": "project",
    "id": "project_opaque_id"
  },
  "subject": "project:example",
  "predicate": "uses_database",
  "value": {
    "text": "The service uses PostgreSQL for transactional data."
  },
  "summary": "Transactional data is stored in PostgreSQL.",
  "source_refs": ["src_opaque_id"],
  "evidence": [
    {
      "source_ref": "src_opaque_id",
      "span_ref": "span_opaque_id"
    }
  ],
  "epistemic_status": "explicit",
  "confidence": 0.97,
  "sensitivity": "internal",
  "created_at": "ISO-8601 timestamp",
  "updated_at": "ISO-8601 timestamp",
  "valid_from": null,
  "valid_until": null,
  "expires_at": null,
  "lifecycle": "active",
  "version": 1,
  "supersedes": [],
  "tags": ["architecture", "database"]
}
```

Avoid unnecessary personally identifying details in IDs and metadata. The precise schema should support typed values without requiring all information to be flattened into prose.

## 4. Epistemic status and confidence

Suggested statuses:

- `explicit`: directly stated by the user or source.
- `inferred`: derived by the model from evidence.
- `confirmed`: explicitly reviewed or confirmed by the user.
- `imported`: imported from a source whose reliability may differ.
- `disputed`: conflicting evidence exists.
- `retracted`: no longer considered valid.

Confidence is an estimate, not a truth guarantee. Do not interpret a high model confidence score as user confirmation. Store confidence method/version where useful.

## 5. Memory extraction policy

The extractor should:

1. Identify whether the event contains durable or task-relevant information.
2. Extract atomic claims and relationships.
3. Produce detailed project updates when project work is discussed.
4. Link every claim to source evidence.
5. Separate user statements from model suggestions and assumptions.
6. Identify temporal qualifiers and avoid treating past state as current.
7. Detect sensitive content and apply policy.
8. Compare against existing memories to update, merge, or flag a conflict.
9. Validate output against a strict schema.
10. Store a brief rationale/trace that can be inspected without leaking secrets.

### Project dossier completeness

When evidence exists, project capture should cover:

- What it is and why it exists.
- Who it serves.
- User-facing features and system behaviors.
- Technical architecture and stack.
- Key modules, APIs, and integrations.
- Requirements and constraints.
- Important decisions with rationale.
- Current implementation status.
- Known defects and unresolved issues.
- Dependencies, risks, milestones, and next tasks.

Do not invent missing details. Use explicit "unknown/not yet discussed" states where needed.

## 6. Update, conflict, and consolidation

- Prefer append-and-version over destructive overwrite.
- A new explicit statement can supersede an older statement, but preserve history and validity periods.
- Conflicting statements should remain visible until resolved when the difference is material.
- Similar memories may be merged only when evidence supports equivalence.
- Preserve source references from all merged records.
- Summaries must be reproducible from underlying records as much as practical.
- Make deletion and correction propagate to derived summaries, indexes, caches, and backups.

## 7. Retrieval and context assembly

Candidate ranking can consider:

- Semantic relevance to the current task.
- Explicit project/scope match.
- Recency and temporal validity.
- Confidence and epistemic status.
- User/provider permissions.
- Sensitivity and sharing policy.
- Token cost and marginal utility.

Use a staged retrieval pipeline:

1. Scope and permission filter.
2. Local keyword/entity lookup.
3. Local semantic vector retrieval (where available).
4. Relationship expansion.
5. Re-ranking and deduplication.
6. Context packet assembly and token budgeting.

Do not send the entire memory store to an assistant. Provide a small set of relevant facts with provenance identifiers and clear distinction between facts and uncertain inferences.

## 8. Lifecycle states

Suggested lifecycle:

- `candidate`: extracted but not yet accepted by policy.
- `active`: available for retrieval.
- `stale`: likely outdated; usable with warning or lower ranking.
- `archived`: excluded from routine retrieval but retained.
- `superseded`: replaced by newer knowledge.
- `deleted`: tombstone created and deletion propagated.

Automatic capture can remain low-friction while applying stricter handling to sensitive or low-confidence memories. The user's configured policy controls whether a candidate becomes active immediately, requires approval, or is discarded.

## 9. Retention and deletion

Support configurable retention for:

- Raw conversation/source events.
- Evidence excerpts.
- Derived memory records.
- Temporary task context.
- Local embeddings and indexes.
- Cloud backup replicas.

Deletion needs tombstones and propagation rules. Define backup expiration and restore behavior so deleted content is not unintentionally resurrected. Cryptographic erasure may help but does not replace a documented deletion process.
