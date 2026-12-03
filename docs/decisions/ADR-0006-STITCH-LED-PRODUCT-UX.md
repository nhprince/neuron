# ADR-0006: Stitch-Led Product UI and UX

- **Status:** Accepted workflow
- **Date:** 2026-12-03

## Context

The first React/Vite dashboard was intentionally a small development shell used to prove the toolchain and API health check. It is not a validated product UX and should not become the design foundation by incremental styling alone.

NEURON serves both everyday users and developers. It must make a privacy-sensitive, technically complex memory product approachable while still exposing detailed project memory and provider permissions.

## Decision

Use Google Stitch as the primary design exploration and prototyping environment for the consumer dashboard and onboarding. Keep the current dashboard shell until a complete design handoff is reviewed.

Repository design sources:
- Root `DESIGN.md`: semantic visual tokens and design rules in Google's open DESIGN.md format.
- `docs/design/STITCH_PROJECT_BRIEF.md`: complete product brief, screen list, key flows, responsive requirements, and Stitch deliverables.

The handoff should include:
1. High-fidelity desktop and mobile screens.
2. A clickable prototype for first-run onboarding and core daily-use flows.
3. Component and interaction states.
4. Final exported semantic `DESIGN.md`.
5. React or HTML/CSS export for selected screens.

The exported design will be adapted to the existing React/Vite + TypeScript architecture. Do not replace API integration, routing, state logic, accessibility, or tests with unreviewed generated code.

## Product UX principles

- Four main destinations: Overview, Memory, Connections and Privacy.
- One guided setup: create private memory space, connect a supported assistant, set privacy defaults.
- Simple empty states and clear next action.
- Distinguish connected, capturing, retrieving context, paused and needs-attention states.
- Detailed project dossiers with progressive disclosure.
- Memory provenance, correction, export and deletion are first-class.
- Mobile is a first-class layout, not a squeezed desktop layout.
- No unsupported compatibility claims, sci-fi decoration, fake analytics, or jargon-heavy onboarding.

## Consequences

- Full production UI implementation is paused until design screens are reviewed.
- Small development-shell fixes may continue where needed for engineering tests.
- The design system is shared with coding agents through root `DESIGN.md`.
- The final design must be checked against real user tasks and responsive states before implementation is considered complete.
