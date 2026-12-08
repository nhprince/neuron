# ADR-0006: NEURON-Owned Product UI and Visual Identity

- **Status:** Accepted
- **Date:** 2026-12-03
- **Supersedes:** The earlier Stitch-led visual direction in this ADR.

## Context

The first React/Vite dashboard was intentionally a small development shell used to prove the toolchain and API health check. It is not a complete production frontend.

Google Stitch was used to explore the product's information architecture, screen coverage, responsive states, and interactions. The exported handoff is now stored under `docs/design/STITCH_HANDOFF_V1/`.

After reviewing the handoff, the product owner chose to retain NEURON's own visual direction instead of adopting Stitch's generated visual styling. The Stitch work remains useful as a reference for screen completeness and selected interaction ideas, but it should not dictate the product's visual identity.

## Decision

Build the complete NEURON frontend in the existing React/Vite TypeScript application using the repository-owned design system in root `DESIGN.md`.

The approved visual direction is:

- Warm off-white canvas and clean white content surfaces.
- Near-black typography and restrained neutral borders.
- Yellow as NEURON's signature accent, used deliberately for primary actions, selected states, active indicators, and a few meaningful highlights.
- Near-black text on yellow surfaces; never white text on primary yellow.
- Calm, polished, responsive productivity UI for the authenticated application.
- A separate, more expressive public marketing site may use cinematic editorial sections and scroll-driven storytelling while retaining the same brand identity.

The product functionality and scope do not change because of this visual decision.

## Frontend scope

The authenticated product frontend must cover:

1. Welcome and guided setup.
2. Overview with populated and first-run empty states.
3. Memory Library, search, filters, detail, and review states.
4. Detailed Project Dossier.
5. Connections and distinct capture/retrieval capability states.
6. Privacy, ownership, permissions, export, and deletion states.
7. Responsive mobile layouts for the primary workflows.

The public marketing site is a separate route/surface and must not be confused with the authenticated application.

## Implementation constraints

- Preserve the existing pnpm monorepo, React/Vite app, Hono API, Zod contracts, memory core, PostgreSQL/Drizzle schema, and accepted infrastructure choices.
- Adapt and implement components inside the existing application. Do not paste Stitch-exported HTML wholesale or create a second application in AI Studio.
- Treat Stitch exports as visual and UX references only. Reuse useful content structure or interaction ideas selectively.
- Keep UI components modular, accessible, keyboard-friendly, and responsive.
- Include loading, empty, error, success, and unavailable states.
- Do not imply that a feature is operational until it is connected to real state and validated.
- Do not invent connector capability, security guarantees, or backend behavior to make a screen appear complete.
- Keep business logic out of presentation components and use existing contracts/ports as the integration boundary.

## Consequences

- The Stitch handoff remains archived as a design reference.
- Root `DESIGN.md` is the single visual-system authority.
- Full frontend implementation can proceed in the existing React/Vite application.
- Work should be delivered in small, testable increments; frontend completion and backend capability completion must be tracked separately.
