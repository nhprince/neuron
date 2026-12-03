---
version: alpha
name: NEURON
description: A calm, trustworthy and accessible interface for a personal memory layer shared across AI assistants.
colors:
  ink: "#17202A"
  text: "#202A35"
  text-muted: "#667085"
  text-subtle: "#98A2B3"
  canvas: "#F6F7F9"
  surface: "#FFFFFF"
  surface-soft: "#F0F2F5"
  border: "#E4E7EC"
  border-strong: "#D0D5DD"
  primary: "#405BD8"
  primary-hover: "#334CC0"
  primary-soft: "#EEF1FF"
  primary-contrast: "#FFFFFF"
  success: "#16845B"
  success-soft: "#EAF7F0"
  warning: "#A96512"
  warning-soft: "#FFF5E5"
  danger: "#C13B42"
  danger-soft: "#FFF0F0"
  info: "#3566A8"
  info-soft: "#EFF6FF"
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
  1: 4px
  2: 8px
  3: 12px
  4: 16px
  5: 20px
  6: 24px
  8: 32px
  10: 40px
  12: 48px
  16: 64px
motion:
  fast:
    duration: 120ms
    easing: "ease-out"
  standard:
    duration: 180ms
    easing: "ease-out"
  entrance:
    duration: 220ms
    easing: "cubic-bezier(0.2, 0.8, 0.2, 1)"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-contrast}"
    rounded: "{rounded.md}"
    height: 40px
    padding: "0 16px"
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

NEURON should feel like a dependable personal productivity tool, not a futuristic AI demo. Its interface should communicate calm control, clarity, ownership and trust. It serves everyday users first while retaining the information density developers need.

Use a restrained neutral foundation with a clear blue primary action color. Use semantic green, amber and red only for statuses and consequences. The UI must feel polished through typography, alignment, spacing, consistent component behavior and precise responsive layouts—not gradients, glowing effects or decoration.

The product promise is One memory. Every intelligence.

## Colors

Use the semantic tokens above consistently. Main application surfaces use canvas; content surfaces use surface; text uses text and text-muted. Use primary for the current action or selected navigation state. Status colors must always include text or an icon; never communicate state with color alone.

Keep contrast at WCAG 2.2 AA targets: 4.5:1 for ordinary text and 3:1 for large text and meaningful UI boundaries. Do not use low-contrast muted text for critical instructions, controls or status information.

## Typography

Use Inter or the platform system sans-serif stack. Prefer a small, clear typographic scale. Headings are confident but not oversized. Body text is readable and concise. Avoid all-caps labels for large quantities of UI; small uppercase metadata may be used sparingly.

## Layout

Desktop dashboard: 240–256px left navigation, a calm top utility bar, and a content area with a readable maximum width. Use a 12-column grid where useful; use 16–24px gaps. Do not stretch forms or text into very wide lines.

Tablet: collapse navigation into a compact rail or menu while preserving the same information hierarchy.

Mobile: design at 390px first-class, not as a squeezed desktop layout. Use a clear top bar and bottom navigation or an accessible compact menu. Primary actions must remain reachable; cards stack vertically; tables become structured cards or horizontally scroll only when truly necessary. Forms use full-width controls and large touch targets.

Prefer a small number of clearly grouped cards over a dashboard packed with vanity metrics. Use whitespace to clarify hierarchy, not to make empty screens appear unfinished.

## Elevation & Depth

Use surface contrast and thin borders for most separation. Shadows are subtle and reserved for overlays, menus and dialogs. Avoid frosted glass, excessive blur, neumorphism and deep floating card stacks.

## Shapes

Use 8–16px corner radii for controls and cards. Reserve pill shapes for compact state labels and segmented status treatments. Keep iconography simple, consistent and paired with clear text labels when meaning is not universal.

## Motion & Micro-interaction

Use short, purposeful transitions for hover, focus, menu opening, loading and state changes. Respect reduced-motion preferences. Do not animate decorative background elements. Loading states must not shift the layout.

## Voice & Content Strategy

Use plain language. Prefer "Connect an assistant", "What NEURON remembers", "Pause capture", "Choose what gets shared", "Export your memory" and "Your memory stays yours". Explain security choices in user language before exposing technical detail. Do not use unexplained jargon such as ciphertext, envelope key or MCP in consumer-facing onboarding.

Be honest about connector capability: distinguish "Connected", "Capturing", "Can provide context", "Paused" and "Needs attention". Do not suggest that connecting means every message is captured automatically.

Use descriptive empty states that explain the next useful step. Use specific button labels, not "Continue" or "Submit" when a more informative action label fits.

## Components

- Buttons: primary action, secondary action, quiet text action and destructive action. One dominant primary action per view.
- Navigation: four primary destinations: Overview, Memory, Connections and Privacy. Settings may sit under the account menu.
- Status: text label plus semantic color/icon; never rely on color alone.
- Cards: consistent padding, border, title, description and optional trailing action.
- Forms: labels above fields, concise help, inline validation and clear error recovery.
- Dialogs: use only for consequential decisions such as deleting memory, revoking a device or changing a privacy permission.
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
- Use a consistent spacing, typography and component system.

Don't:
- Use sci-fi motifs, glowing neon, brain/network stock illustrations, excessive gradients or glassmorphism.
- Fill the overview with fake counts, charts or empty placeholder metrics.
- Hide capture and sharing permissions behind a generic "connected" indicator.
- Send all memories to every assistant.
- Make every memory require manual approval; use risk-based review.
- Use tiny grey helper text, icon-only navigation without accessible names, or controls smaller than comfortable touch targets.
