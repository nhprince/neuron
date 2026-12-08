# NEURON — Google Stitch Product UI Brief

**Purpose:** Produce the approved visual design and responsive interaction model for the real NEURON product. The current React dashboard is a temporary implementation shell, not a design reference.

**Design reference:** Import the repository-root DESIGN.md into Stitch. It is written using Google's open DESIGN.md structure. Keep the design system semantic and consistent.

## Product summary

NEURON is a user-owned memory layer that carries useful context across multiple AI assistants. It automatically captures useful information from supported interactions, organizes it as detailed profile and project memory, and provides only relevant, permission-filtered context to another connected assistant.

Tagline: **One memory. Every intelligence.**

The interface must make a complex privacy-sensitive product feel simple for everyday users, while exposing enough detail for developers and power users.

## Core UX objective

A first-time user should understand the product in seconds, complete one guided setup, connect a supported assistant, understand exactly what that connection can capture and retrieve, and then let NEURON work automatically. Ordinary low-risk memories should not require manual approval one by one. Sensitive, uncertain or conflicting memories must remain reviewable.

Do not promise universal capture. The UI must distinguish connection, capture and context retrieval capabilities for each provider.

## Target users

1. Everyday multi-assistant users who want AI tools to remember their preferences and important context without technical setup.
2. Developers and power users who need detailed project continuity: architecture, stack, features, decisions, constraints, status, unresolved problems and next steps.

## Information architecture

Use four primary destinations:

- **Overview** — system status, recent memory activity, connected assistant health and the next useful action.
- **Memory** — profile memory, projects, facts, decisions, preferences, and items needing review.
- **Connections** — connected assistants with separate capture and retrieval capabilities, permissions, pause/reconnect controls and last activity.
- **Privacy** — encryption/recovery explanation, sharing permissions, provider access, device management, export and deletion.

Account/profile and secondary settings can live in a small account menu. Avoid a large, complex settings tree.

## Screens to design

Create a coherent responsive web application with these linked screens:

### 1. Welcome and setup

A calm welcome screen explaining: "Your assistants can share context, without you repeating yourself." One clear primary action: **Set up NEURON**. Explain in short steps what happens, what remains under the user's control and what is shared with providers.

### 2. Guided connection flow

A simple 3-step setup:

1. Create the user's private memory space and explain recovery in plain language.
2. Connect the first assistant using its supported provider flow.
3. Choose sensible privacy defaults and finish.

Show connector capability labels before the user connects: captures conversations, can provide memory context, supports background operation, or requires an explicit action. Never imply capabilities that are not verified. Provide a skip/finish-later path without blocking access to the app.

### 3. Overview — populated state

A calm overview with:

- Overall memory status and last successful sync/capture.
- A small "Connected assistants" summary.
- Recent memory changes (not raw transcripts).
- Projects with recent activity.
- A useful "Needs your attention" area only when something requires action.
- A clear capture pause control.

Avoid fake vanity metrics, giant hero artwork and empty charts. Do not show a count as proof of quality. Prioritize useful information and the next action.

### 4. Overview — first-run empty state

Show what the user can do next when there are no memories and no connections. Explain the benefit, offer one primary action to connect an assistant, and keep other sections informative but quiet. Do not render zero-filled metric cards.

### 5. Memory library

A searchable, filterable list with clear categories: Profile, Preferences, Projects, Decisions, Knowledge and Temporary. Each memory item should expose a concise factual statement, type, scope, source, last updated and confidence/review status. Include edit, confirm, archive and delete interactions. Avoid a dense database-table look for consumer users.

### 6. Project dossier detail

A high-quality project view that preserves technical depth without overwhelming users. Sections:

- Overview
- Features and functionality
- Architecture and data flow
- Technologies
- Decisions
- Constraints
- Current status and milestones
- Risks
- Open questions
- Next steps

Show source/provenance for facts. Make the dossier easy to scan, with progressive disclosure for technical details. Support a compact summary plus a full detail view.

### 7. Connections

Cards for supported AI assistants. Each card shows separate statuses:

- Connected / needs attention / paused.
- Capturing conversations: supported, limited or unsupported.
- Providing context: supported, limited or unsupported.
- Background operation: supported, limited or unsupported.
- Permissions and last activity.

Provide clear actions for connect, pause, reconnect, configure permissions and disconnect. Do not invent provider logos or compatibility.

### 8. Privacy and ownership

Explain clearly:

- Memory is encrypted on the user's trusted device before cloud synchronization.
- The managed vault is intended to hold ciphertext only.
- The connected AI provider can see context intentionally sent to it.
- The user can inspect, export and delete memory.
- Lost recovery material may mean data cannot be recovered; make this understandable before setup completes.

Include device list, recovery status, connected provider access, per-provider memory-sharing permissions, export, and permanent deletion.

### 9. Mobile responsive views

Create mobile versions at approximately 390px width for:

- Overview
- Memory library
- Project dossier
- Connections
- Privacy

Mobile is a first-class layout. Use stacked cards, compact navigation, readable labels, touch-friendly controls and no desktop-only sidebars or tiny tables.

## Visual direction

Follow DESIGN.md. Overall feeling: calm, professional, mature, minimal, trustworthy and precise. It should look like a polished modern productivity product—not a sci-fi AI dashboard.

Use restrained neutral surfaces, strong readable typography, one confident primary color, subtle borders, consistent spacing and disciplined iconography. Avoid decorative brain imagery, neon gradients, excessive rounded pills, glassmorphism, oversized abstract artwork, vanity charts and unnecessary animation.

Design for accessibility: WCAG 2.2 AA contrast targets, visible keyboard focus, semantic labels, clear validation and comfortable touch targets.

## Interaction prototype

Link the main path so it can be played:
Welcome → Setup → Connect assistant → Privacy defaults → Overview → Memory library → Project dossier → Connections → Privacy.

Show representative interactions:

- Connect an assistant.
- Pause capture.
- Open a memory and inspect its source.
- Edit/confirm a proposed memory.
- Change what one provider may receive.
- Export memory.
- Show a confirmation dialog before permanent deletion.

The prototype may use synthetic sample content. Mark sample providers as illustrative unless the platform capability is verified.

## Deliverables

1. High-fidelity responsive screen designs for all screens above.
2. Clickable prototype of first-run setup and the key daily-use journeys.
3. Reusable component system and responsive states.
4. Final semantic design system exported as DESIGN.md.
5. Exported React code or HTML/CSS for selected approved screens.
6. A short note describing any UX decisions or capability assumptions that require product review.

Do not implement backend logic. Do not invent real provider compatibility. The code export is a design handoff; we will adapt it to the existing React/Vite + TypeScript app after the design is approved.
