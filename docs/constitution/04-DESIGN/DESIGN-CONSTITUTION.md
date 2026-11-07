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

Measured 2026-11-07: `apps/hospital-web` has 15 `.tsx` files and the default Next
scaffold palette (`#0a0a0a`, `#ededed`, `#ffffff`, `#171717`) with Geist fonts.
There is no token file, no shared component layer, no status mapping.

This is gap **G-01** and it is the largest visible gap between the pitch and the
product. Until it is closed, the workstation MUST NOT be shown to a customer as
a designed product; it may be shown as a working prototype with that stated.

Sequence to close it (no new design invention required):

1. Port tokens from `app_color_tokens.dart` into `globals.css` as CSS vars.
2. Build four primitives: `Button`, `Field`, `Table`, `StatusBadge`.
3. Build three composites: `PatientHeader`, `RefusalBanner`, `MoneyCell`.
4. Restyle the ten existing routes against those, one route per PR.
5. Add axe checks to the Playwright suite for each route.

## 8. Design acceptance

A screen passes when a user who has never seen Wumi can state, without help,
what the screen is for, what the primary action does, and what happened after
they did it. If a screen needs a tooltip to explain its purpose, it fails — and
that failure is a design defect, not a training problem.
