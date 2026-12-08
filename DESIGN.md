---
version: alpha
name: NEURON
description: A calm, trustworthy and accessible personal memory layer with a warm neutral foundation and a confident yellow signature accent.
colors:
  ink: "#171717"
  text: "#242424"
  text-muted: "#626262"
  text-subtle: "#858585"
  canvas: "#F7F7F5"
  surface: "#FFFFFF"
  surface-soft: "#F1F1ED"
  border: "#E5E5DF"
  border-strong: "#D4D4CC"
  primary: "#FACC15"
  primary-hover: "#EAB308"
  primary-soft: "#FFF7CC"
  primary-contrast: "#171717"
  focus: "#8A6A00"
  success: "#16734A"
  success-soft: "#EAF6EF"
  warning: "#92520B"
  warning-soft: "#FFF3E0"
  danger: "#B93838"
  danger-soft: "#FDECEC"
  info: "#315F91"
  info-soft: "#EAF2FB"
  text-strong: "#4D4D45"
  text-secondary: "#66665E"
  text-body: "#77776F"
  text-meta: "#8A8A82"
  text-caption: "#A0A097"
  border-soft: "#F0F0EB"
  border-tint: "#E9E2C6"
  border-accent: "#E9D98A"
  surface-tint: "#FFFCF0"
  surface-selected: "#FFFCED"
  surface-hover: "#FAFAF7"
  surface-badge: "#F4F4EF"
  surface-input: "#FFFEFC"
  danger-text: "#994444"
  danger-hover: "#982D2D"
  success-text: "#286B49"
  info-text: "#45647D"
  icon-tint: "#71601C"
  icon-tint-soft: "#806700"
  badge-tint: "#715900"
  notice-strong: "#383323"
typography:
  display:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: 36px
    fontWeight: 650
    lineHeight: 1.12
    letterSpacing: "-0.035em"
  heading-lg:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: 24px
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  heading-md:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
  body-sm:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: 12px
    fontWeight: 550
    lineHeight: 1.4
  caption:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: 11px
    fontWeight: 400
    lineHeight: 1.45
rounded:
  xs: 6px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  2xl: 24px
  3xl: 32px
  4xl: 40px
  5xl: 48px
  6xl: 64px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-contrast}"
    rounded: "{rounded.md}"
    height: 40px
    padding: 16px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    height: 40px
    padding: "0 16px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    height: 42px
    padding: "0 12px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: 20px
---

# NEURON Design System

## Overview

NEURON should feel like a thoughtful, dependable personal productivity product: quietly confident, warm, precise, and easy to understand. It is not a futuristic AI demo or a generic enterprise admin panel. The interface serves everyday users first while retaining the depth developers need for complex project memory.

The product promise is **One memory. Every intelligence.**

The visual identity is built on a warm off-white canvas, clean white surfaces, near-black typography, fine neutral borders, and a distinctive yellow accent. Yellow gives NEURON recognition and energy; it must be used deliberately rather than spread across every surface.

Use plain language. Prefer "Connect an assistant", "What NEURON remembers", "Pause capture", "Choose what gets shared", "Export your memory" and "Your memory stays yours". Explain security choices in user language before exposing technical detail. Do not use unexplained jargon such as ciphertext, envelope key or MCP in consumer-facing onboarding.

Be honest about connector capability: distinguish "Connected", "Capturing", "Can provide context", "Paused" and "Needs attention". Do not suggest that connecting means every message is captured automatically.

Use descriptive empty states that explain the next useful step. Use specific button labels, not "Continue" or "Submit" when a more informative action label fits.

## Colors

Use the semantic tokens above consistently.

NEURON's tokens have two layers:

- **Semantic tokens** (`ink`, `text`, `canvas`, `surface`, `border`, `primary`, `success`,
  `warning`, `danger`, `info`, `focus`, …) are the vocabulary components should use. They
  name a role, and nothing else.
- **Extended tokens** (`text-strong`, `text-body`, `text-meta`, `text-caption`, `border-soft`,
  `surface-tint`, `surface-selected`, `danger-text`, …) name additional steps of the warm
  neutral, yellow-tint and semantic families. They exist because the product genuinely uses
  more steps than the short list: a warm off-white canvas family, a stepped neutral text
  ladder, yellow-tinted selection surfaces, and darker text variants for semantic states.
  They were added after an audit found the product rendering ~230 distinct colours while
  this document described 22.

Components should prefer the semantic layer. Reach for an extended step only when the
semantic token is the wrong weight for the job, and say so in a comment.

- **Canvas and surfaces:** Use the warm neutral canvas for the application background, white for primary content surfaces, and the soft neutral surface for grouped areas and secondary controls.
- **Yellow signature accent:** Use primary yellow for the main call to action, important selected states, active navigation indicators, key highlights, and a small number of meaningful emphasis points. Pair yellow fills with near-black text and icons.
- **Soft yellow:** Use the pale yellow token for selected navigation backgrounds, selected filters, gentle highlights, and non-critical emphasis.
- **Neutral structure:** Use near-black text, muted supporting text, and restrained borders to establish hierarchy. Do not use yellow as body text on white.
- **Neutral text ladder:** `text-strong` → `text` → `text-secondary` → `text-body` → `text-muted` → `text-meta` → `text-subtle` → `text-caption` runs dark to light. Pick one step per role and keep it consistent; do not introduce a new grey because one value looks slightly better in one place.
- **Semantic states:** Keep success, warning, danger, and informational colors distinct from the brand accent. A yellow brand button must not be mistaken for a warning state. Use `success-text`, `danger-text` and `info-text` when a state needs text-on-white rather than text-on-soft.
- **Focus:** Use the darker focus token or another clearly visible outline for keyboard focus; do not rely on a pale yellow glow.

Do not use large saturated yellow panels as default backgrounds. Avoid using yellow for every icon, border, badge, or decorative shape. Yellow should be recognizable because it is intentional and relatively scarce.

Keep contrast at WCAG 2.2 AA targets: 4.5:1 for ordinary text and 3:1 for large text and meaningful UI boundaries. Never place white text on the primary yellow token. Status colors must always include text or an icon; never communicate state with color alone.

## Typography

Use Inter or the platform system sans-serif stack. Prefer a small, clear typographic scale. Headings are confident but not oversized. Body text is readable and concise. Avoid all-caps labels for large quantities of UI; small uppercase metadata may be used sparingly.

Use strong near-black typography for primary headings. Reserve accent-colored text for short emphasis, not long paragraphs.

## Layout

Desktop dashboard: 240–256px left navigation, a calm top utility bar, and a content area with a readable maximum width. Use a 12-column grid where useful; use 16–24px gaps. Do not stretch forms or text into very wide lines.

Tablet: collapse navigation into a compact rail or menu while preserving the same information hierarchy.

Mobile: design at 390px first-class, not as a squeezed desktop layout. Use a clear top bar and bottom navigation or an accessible compact menu. Primary actions must remain reachable; cards stack vertically; tables become structured cards or horizontally scroll only when truly necessary. Forms use full-width controls and large touch targets.

Prefer a small number of clearly grouped cards over a dashboard packed with vanity metrics. Use whitespace to clarify hierarchy, not to make empty screens appear unfinished.

Marketing pages are a separate public experience. They may use more expressive editorial composition, dark cinematic scenes, and scroll-driven storytelling, while retaining NEURON's warm neutral and yellow identity. Do not let marketing-page effects leak into the authenticated application's calm productivity interface.

## Elevation & Depth

Use surface contrast and thin borders for most separation. Shadows are subtle and reserved for overlays, menus and dialogs. Avoid frosted glass, excessive blur, neumorphism and deep floating card stacks.

## Shapes

Use 8–16px corner radii for controls and cards. Reserve pill shapes for compact state labels and segmented status treatments. Keep iconography simple, consistent and paired with clear text labels when meaning is not universal.

## Components

- Buttons: primary action uses a yellow fill with near-black text; also provide secondary, quiet text, and destructive actions. One dominant primary action per view.
- Navigation: four primary destinations: Overview, Memory, Connections and Privacy. Use a restrained pale-yellow selection treatment and a clear active indicator, not a large solid-yellow sidebar.
- Status: text label plus semantic color/icon; never rely on color alone. Do not use brand yellow as a generic warning state.
- Cards: consistent padding, border, title, description and optional trailing action.
- Forms: labels above fields, concise help, inline validation and clear error recovery.
- Dialogs: use only for consequential decisions such as deleting memory, revoking a device or changing a privacy permission.
- Micro-interactions: short, purposeful transitions for hover, focus, menu opening, loading and state changes. Respect reduced-motion preferences; do not animate decoration or shift layout while loading.
- Memory item: title, short factual content, kind, project/global scope, source/provenance, last updated, and review state.
- Project dossier: overview, features, architecture, technologies, decisions, constraints, current status, milestones, risks, open questions and next steps.
- Assistant integration card: provider name, distinct capture/retrieval capability indicators, permission summary, last successful activity, pause/reconnect control.
- Privacy controls: plain-language explanation, current setting, what it affects, and a reversible action where possible.

## Do's and Don'ts

Do:

- Make first-run setup short, guided and jargon-free.
- Show the next useful action and the system's current state.
- Let users inspect, correct, export and delete memories.
- Provide responsive layouts and keyboard-accessible controls.
- Use yellow to identify important actions and selected states, balanced by generous neutral space.
- Keep the authenticated app calm and the public marketing site expressive.

Don't:

- Use sci-fi motifs, glowing neon, brain/network stock illustrations, excessive gradients or glassmorphism in the app.
- Fill the overview with fake counts, charts or empty placeholder metrics.
- Hide capture and sharing permissions behind a generic "connected" indicator.
- Send all memories to every assistant.
- Make every memory require manual approval; use risk-based review.
- Use yellow for long text, every icon, every border, or semantic warning messages.
- Use tiny grey helper text, icon-only navigation without accessible names, or controls smaller than comfortable touch targets.
