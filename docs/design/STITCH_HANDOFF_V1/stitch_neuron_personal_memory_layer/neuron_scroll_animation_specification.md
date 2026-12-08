# NEURON — Scroll Animation & Implementation Specification

This document specifies the scroll-driven choreography for the public NEURON marketing website (`/`) so it can be implemented cleanly in **React + Vite + TypeScript** using **GSAP ScrollTrigger** and/or **Framer Motion**.

---

## 1. Global Motion Principles

- **Narrative arc:** _Scattered information → Connected fragments → Organized memory → Selected context → Different AI destinations._
- **Performance:** Animate `transform` and `opacity` only. Never animate layout properties (`width`, `height`, `top`, `left`).
- **No scroll hijacking:** Preserve native browser scrolling across all sections.
- **Reduced motion (`prefers-reduced-motion: reduce`):** Disable parallax, drift, and continuous transitions; render every section in its final legible state immediately.

---

## 2. Scene-by-Scene Animation Specification

### Scene 01 — Cinematic Opening Hero (`#top`)

- **Trigger:** Page load + subtle mousemove inside `#hero-space` + initial scroll (`0` → `400px`).
- **Starting state:** Information fragments float at distinct depth offsets (`data-depth: 0.04–0.12`) with dashed SVG connection lines at `0.35` opacity.
- **Ending state:** On cursor movement, fragments shift proportionally by depth (`nx * depth * 180px`); on scroll, fragments gently converge toward the central Personal Vault core while connection lines solidify.
- **Timing / Easing:** `180ms ease-out` for cursor response; scroll-scrubbed (`scrub: 0.6` in GSAP).
- **Mobile fallback:** Static 2-column fragment preview below CTAs; no mousemove listener.

### Scene 02 — Disconnected Problem Panels (`#problem`)

- **Trigger:** ScrollTrigger entering `#problem` (`start: "top 80%"`, `end: "bottom 20%"`, `scrub: true`).
- **Starting state:** Three knowledge panels aligned in a loose editorial grid.
- **Ending state:** Panels drift subtly in opposing vertical directions (`data-drift: -12, +16, -8`), visually reinforcing fragmentation.
- **Mobile fallback:** Stacked vertical cards with zero horizontal or vertical drift.

### Scene 03 — Convergence & Transformation (`#transformation`)

- **Trigger:** Section enters viewport (`start: "top 70%"`).
- **Starting state:** Fragmented cards sit ungrouped above the fold.
- **Ending state:** Cards settle into three clean category columns (_Preferences_, _Projects_, _Personal & Goals_) inside the structured vault frame; `"One memory. Every intelligence."` header reveals.
- **Timing / Easing:** `500ms cubic-bezier(0.2, 0, 0, 1)`.

### Scene 04 — Sticky Scrollytelling (`#how-it-works`)

- **Trigger:** Sticky right-hand preview pinned (`lg:sticky lg:top-[96px]`) while left-hand steps (`01 Capture`, `02 Organize`, `03 Retrieve`) pass through the viewport center (or are clicked).
- **Starting state:** Step 01 active (`border-primary`), preview shows incoming fragments from Claude Desktop and Cursor.
- **Ending state:** Step 02 transitions preview to categorized structure; Step 03 transitions preview to a permission-filtered context package (`~640 tokens`).
- **Mobile fallback:** Stacked 3-step vertical cards without sticky pinning.

### Scene 05 — Interactive Intelligence Hub (`#intelligences`)

- **Trigger:** Click or hover on destination cards (`AI assistant`, `Coding agent`, `Writing assistant`, `Research tool`).
- **Starting state:** `AI assistant` selected; context explanation panel displays working preferences & study schedule.
- **Ending state:** Selecting another destination highlights its border (`border-2 border-primary`) and updates the context panel with its specific permission-filtered scope.

### Scene 06 — Unfolding Project Dossier (`#projects`)

- **Trigger:** Scroll reveal of the 10-layer _Baksho_ project dossier grid.
- **Starting state:** Layers at `opacity: 0, translateY(12px)`.
- **Ending state:** Staggered `60ms` reveal into full 5×2 desktop grid (`2×5` on mobile).

### Scene 07–09 — Privacy Layers, Resolution & Final CTA

- **Trigger:** Scroll entry into `#privacy` and `#bigger-picture`.
- **Behavior:** The 5-layer vault stack highlights Layer 5 (_Context shared with AI providers_) to visually clarify the trust boundary; `#bigger-picture` resolves the dark-mode visual language from Scene 01 with organized pathways.

---

## 3. Route Separation for Implementation Handoff

- **Public Marketing Site (`/`):** `MarketingLanding.html` (Desktop) & `MarketingMobile.html` (Mobile).
- **Authenticated Application (`/app`):** `Welcome.html` → `GuidedSetup.html` → `OverviewPopulated.html` / `OverviewEmpty.html` → `MemoryLibrary.html` → `ProjectDossier.html` → `Connections.html` → `PrivacyOwnership.html`.
