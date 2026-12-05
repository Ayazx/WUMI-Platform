# Design Constitution

Doc ID: WUMI-DES-001 · v1.0 · Status: in force · Owner: design function.

## 1. There is already a design system. Do not write a second one.

`wumi-health/docs/DESIGN-SYSTEM.md` (31 KB, §1–§10) is the living record, with
locked decisions D-05, D-06, D-08, D-09, D-57 and the accessibility bar QUAL-01.
`lib/core/theme/app_color_tokens.dart` is the only place a hex literal may
appear on mobile. `docs/UX-PATTERNS.md` holds interaction patterns.

This document does **not** restate those values. It fixes the rules that keep the
two surfaces from drifting apart, and it records where the workstation has no
design at all.

**Rule D-00:** if this document and `DESIGN-SYSTEM.md` disagree, the design
system doc wins and this file is corrected in the same change.

## 2. Colour

Three user-selectable themes on mobile (D-57 LOCKED), orthogonal to light/dark:

| Theme | Character | Status |
|---|---|---|
| Sky Clinical | sky-teal on pale sky-white, pastel-cyan accent | default, complete |
| Teal·Navy·Gold | navy chrome, teal actions, gold accent | complete |
| Cyan·Peach | cool cyan base, warm peach accent | complete |

Brand anchors that appear in all material: `#3db598` teal, `#073651` navy,
`#34f6c5` accent. The app's default primary is `skyPrimary #126E84` with
`skyPrimaryDark #0F5A6E`, background `#F2FAFC`, surface `#FFFFFF`, text
`#12313A`.

- **D-01** No `Color(0xFF…)` outside `app_color_tokens.dart` (D-08, enforced).
- **D-02** Semantic, not literal: `errorRed`, `successGreen`, `warningAmber`.
  A screen never picks a colour for a status; it asks for the status token.
- **D-03** Text on a coloured surface is verified at ≥ 4.5:1, not assumed.
- **D-04** The workstation defines the same tokens as CSS custom properties
  once. One theme (Sky Clinical light) until a facility asks otherwise.

## 3. Typography, spacing, radius

Defined in `DESIGN-SYSTEM.md` §3–§4 and consumed through
`lib/core/theme/app_typography.dart`. Two rules matter at review time:

- **D-05** One type ramp. A new size is a design-system change, not a local
  override.
- **D-06** Spacing comes from the scale. A stray `13` or `27` is a defect.

## 4. Component contracts

`DESIGN-SYSTEM.md` §5 marks component contracts as locked (🔒). A component
exists once, in the shared layer, with:

purpose · anatomy · variants · states (default, hover/focus, pressed, disabled,
loading, error, empty) · accessibility requirements · usage guidance ·
prohibited usage · test requirement.

- **D-07** Building a second button, table, badge, or dialog for one screen is
  rejected. Fix the shared one.
- **D-08** A component that cannot render its empty, loading, and error state is
  incomplete (R-17).
- **D-09** Medical content is never a component's decoration. No patient data in
  placeholders, demos, or screenshots committed to the repo.

## 5. Motion

`DESIGN-SYSTEM.md` §7. Motion communicates state change, never entertains.

- **D-10** 120–240 ms for state transitions; nothing above 400 ms for an
  interaction response.
- **D-11** `prefers-reduced-motion` (web) and `MediaQuery.disableAnimations`
  (Flutter) disable all non-essential motion.
- **D-12** No animation on a clinical value. A result that animates invites a
  misread.

## 6. Accessibility bar

QUAL-01, WCAG 2.2 AA.

- Contrast 4.5:1 body / 3:1 large and UI.
- Keyboard-complete operation with a visible focus ring.
- Screen-reader labels on every control; status changes announced.
- Target size ≥ 24×24 (AA), ≥ 44×44 on touch-first screens.
- Text scales to 200% without clipping a value or a button.
- Colour is never the only carrier of meaning — status has text or an icon.

## 7. The workstation gap

Measured 2026-11-07, corrected after inspecting the rendered app: the workstation
already has a consistent dark slate/teal palette (301 `slate`, 54 `teal`, 37
`amber` Tailwind usages across 13 routes). What it lacked was a token layer, a
shared component layer, and a status mapping — plus a real defect: `globals.css`
overrode the loaded Geist font with `Arial` and carried unused starter
light/dark variables that disagreed with every page.

Closed on 2026-11-07:

- tokens in `app/globals.css` (CSS custom properties + `@theme inline`), no hex
  literal outside that file;
- `Button` (primary/secondary/ghost/danger), `Banner` (success/warn/danger,
  `role="status"`), `StatusBadge` (one status → label + tone map);
- `/queue` and `Nav` migrated to tokens and primitives; `:focus-visible` ring and
  `prefers-reduced-motion` added globally;
- verified: build clean, 7 Playwright tests pass, computed styles show
  `#020617` surface, `#f1f5f9` ink, Geist body font, and every token utility is
  present in the built CSS.

Closed 2026-11-08: all 12 routes migrated to tokens (0 slate/teal literals
remain), `/reception` renders a result card, and an axe gate covers 12 routes.
The audit found real defects, since fixed: primary button contrast was 3.4:1
(accent darkened to #0f766e, now 5.0:1) and five controls on the patient
workspace had no accessible name.

Still open: `/billing/[id]` has no axe test (needs a stable invoice id), and
no clinician has run the usability protocol (`CLINICAL-TESTING.md` §4).

Sequence to finish it (no new design invention required):

1. Migrate the remaining routes to tokens and primitives, one route per PR.
2. Replace `/reception`'s JSON dump with a patient result card.
3. Add axe checks to the Playwright suite for each route.

## 8. Design acceptance

A screen passes when a user who has never seen Wumi can state, without help,
what the screen is for, what the primary action does, and what happened after
they did it. If a screen needs a tooltip to explain its purpose, it fails — and
that failure is a design defect, not a training problem.
