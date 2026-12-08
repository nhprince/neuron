# NEURON — User Personas and Journeys

## Persona 1: The everyday AI user

**Profile:** Uses two or more general AI assistants for personal planning, learning, writing, research, and everyday questions.

**Pain points**

- Repeats stable preferences and background.
- Has useful context split between assistants.
- Does not want to manage databases or prompts.
- Expects setup to be simple and subsequent operation automatic.

**Needs**

- A guided setup with clear permissions.
- Reliable automatic memory capture for supported clients.
- Safe defaults for sensitive personal information.
- A simple way to pause, inspect, correct, and delete memory.

**Success moment:** A second assistant already knows a relevant preference or ongoing goal without the user repeating it.

## Persona 2: The developer / power user

**Profile:** Uses multiple AI tools for software development, debugging, research, architecture, and project planning.

**Pain points**

- A new assistant lacks repository and project history.
- One-line summaries omit implementation details and decisions.
- Technical constraints and unresolved issues are forgotten.
- Project context must be manually copied between AI tools.

**Needs**

- Detailed project dossiers.
- Architecture and decision history.
- Versioned facts with provenance and timestamps.
- Context retrieval by project, repository, feature, or task.
- Token-budget-aware context packages.

**Success moment:** An assistant can explain a project's architecture, current state, key trade-offs, and next steps accurately after switching providers.

## Persona 3: The AI application developer

**Profile:** Builds an AI application and wants persistent user context without implementing a complete memory stack.

**Pain points**

- Different memory behavior across models.
- Cost and complexity of bespoke memory pipelines.
- User trust and data ownership challenges.
- Vendor-specific memory APIs.

**Needs**

- Stable schemas and SDK.
- Search, write, retrieve, and permission APIs.
- Local/self-hosted options.
- Clear privacy model and integration examples.

**Success moment:** Their application can request authorized context using the same documented NEURON interface.

## Core journey: setup once, operate automatically

1. User visits NEURON and understands the value proposition and privacy boundary.
2. User creates an account.
3. The trusted client initializes encryption and offers a tested recovery path.
4. User installs/activates the companion.
5. User connects supported AI platforms through their supported authorization path.
6. NEURON shows each connector's exact capabilities: capture, retrieve, both, or limited.
7. User accepts a clear default permission policy.
8. The system begins operating automatically for authorized events.
9. A simple dashboard shows connection health, memory activity, and actionable errors.

## Core journey: project continuity

1. User works with Assistant A on a project.
2. The connector captures the conversation content/events available under the user's authorization.
3. Memory extraction creates detailed records for project purpose, users, features, architecture, technologies, decisions, constraints, completed work, and open questions.
4. Existing memories are updated with version history rather than blindly duplicated.
5. Source references are preserved according to retention settings.
6. A later request to Assistant B triggers relevant retrieval.
7. Assistant B receives a concise context packet with source IDs and project state.
8. New information from Assistant B is incorporated, subject to source and permission rules.

## Trust journey: sensitive information

1. A conversation contains sensitive or uncertain information.
2. The client applies category and sensitivity rules.
3. The policy may exclude it, keep it local, require confirmation, or permit it for a limited scope.
4. The dashboard explains what was stored and why.
5. A provider receives only specifically authorized context needed for a task.
6. The sharing event is visible in the audit trail.

## Failure journey: offline device

1. User loses connectivity.
2. Trusted client queues encrypted sync operations locally.
3. Local memory remains available on the device if it is unlocked and healthy.
4. The UI shows pending synchronization without exposing plaintext in logs.
5. When connectivity returns, operations sync idempotently.
6. Conflict resolution preserves provenance and avoids silent data loss.

## Failure journey: lost device or recovery material

1. User reports a lost device.
2. User revokes that device from another authorized device or through the defined recovery path.
3. Remaining devices continue under the account's key policy.
4. A new device enrolls through secure recovery or an existing trusted device.
5. If no valid recovery mechanism remains, the UI must clearly explain that zero-knowledge encryption may make data unrecoverable. The service must not claim it can recover plaintext without keys.

## UX guardrails

- Avoid requiring users to classify every memory manually.
- Make automatic capture visible and controllable.
- Never describe an integration as fully automatic unless it has been tested end-to-end for that provider.
- Distinguish "connected" from "capturing" and "retrieving."
- Explain downstream provider visibility whenever context is shared.
- Keep memory controls approachable, even if advanced policy settings exist.
