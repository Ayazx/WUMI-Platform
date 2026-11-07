# Web Frontend Standards (workstation)

Doc ID: WUMI-ENG-003 · v1.0 · Scope: `apps/hospital-web`.

## 1. Honest baseline (measured 2026-11-07)

| Fact | Value |
|---|---|
| `.tsx` files under `app/` + `components/` | 15 + 3 UI primitives |
| Runtime dependencies | 5 |
| Palette | dark desk theme expressed as Tailwind literals — 301 `slate`, 54 `teal`, 37 `amber` usages across 13 pages |
| Token layer | `app/globals.css` CSS custom properties + `@theme inline`, since 2026-11-07 |
| Font | Geist / Geist Mono via `next/font` (the starter's `font-family: Arial` override was removed — Geist was loaded but unused) |
| Design system in use | tokens + 3 primitives (`Button`, `Banner`, `StatusBadge`); 12 of 13 routes still on raw Tailwind literals |
| CI | **none** in either repo |

Correction to an earlier version of this document: the palette is **not** the
Next scaffold default. The app already had a consistent slate/teal dark theme;
what it lacked was a token layer, a component layer, and a status mapping. The
starter leftovers were `globals.css`'s unused light/dark variables and an
`Arial` body font that overrode Geist.

## 2. What the workstation must become

A shared desk browser for reception, clinicians, lab, pharmacy, and admin. That
means dense tables, keyboard-first operation, printable output, and no install.
The design language is **inherited from the Flutter app**, not invented here.

- **WF-01** Tokens come from `wumi-health/docs/DESIGN-SYSTEM.md` and
  `lib/core/theme/app_color_tokens.dart`. The workstation defines them once as
  CSS custom properties in `app/globals.css`; no hex literal in a component.
- **WF-02** Brand anchors that must survive any restyle: `#3db598` (teal),
  `#073651` (navy), `#34f6c5` (accent). The Flutter theme's `skyPrimary`
  (`#126E84`) is the app-side equivalent; where the two disagree, the
  DESIGN-SYSTEM doc wins and both are corrected in one change.
- **WF-03** Three themes exist on mobile (Sky Clinical default, Teal·Navy·Gold,
  Cyan·Peach). The workstation ships **one** theme (Sky Clinical, light) until a
  facility asks otherwise. Shipping three half-finished themes is worse than one
  finished one.
- **WF-04** Dark mode is not in scope until the light theme is complete
  (DESIGN-SYSTEM §8 records the same status on mobile).

## 3. Route contract

Every route in `app/` MUST have:

1. A server-side read (RSC or server action). No client fetch of clinical state.
2. A role gate at the top of the page, plus the real gate in the RPC.
3. Three states rendered: loading (skeleton), empty (what to do next), error
   (the actual refusal message).
4. One Playwright test asserting the route renders for its role.

Current routes: `/` (home + claims), `/login`, `/reception`, `/queue`,
`/patients/[id]`, `/billing`, `/billing/[id]`, `/rails`, `/lab`, `/pharmacy`.
Seven e2e tests cover login, reception, queue, patient workspace, billing.
`/lab` and `/pharmacy` are **untested at the browser level** — G-02.

## 4. Component rules

- **WF-05** One `Table` primitive with a sticky header and a right-aligned money
  column. Do not build a second table.
- **WF-06** Status is a token, not a colour choice made per screen:
  `draft | issued | paid | void` for invoices, `ordered | claimed | resulted |
  signed` for orders. One mapping function, one place.
- **WF-07** Every destructive or money-moving action is a form POST (server
  action), never a bare link. Double-submit is prevented by the server, not by a
  disabled button.
- **WF-08** Money renders through one helper: `PKR 2,700` — integer paisa in,
  grouped string out, no float arithmetic at render.
- **WF-09** Refusals render in a persistent banner with the RPC's message
  verbatim plus a human sentence. Never a toast that disappears before it is
  read, and never an unhandled error page (R-09).
- **WF-10** Patient identity is shown as name + CNIC last 4 + record id prefix.
  Never the full CNIC on a shared screen, never a bare name in a picker.

## 5. Accessibility bar

WCAG 2.2 AA for every screen a patient or staff member must use.

- Contrast ≥ 4.5:1 body, ≥ 3:1 large text and UI borders.
- Full keyboard operation: tab order follows reading order, focus ring always
  visible, no keyboard trap in modals.
- Every input has a label element, not a placeholder.
- Errors are announced (`role="alert"`), not colour-only.
- Target size ≥ 24×24 CSS px (2.2 AA), ≥ 44×44 for touch-first screens.
- `prefers-reduced-motion` disables non-essential transitions.

## 6. Performance budget (proposed, pending approval)

| Route | p95 server render | Notes |
|---|---|---|
| `/reception` lookup result | < 800 ms | one desk action |
| `/queue` | < 1.5 s | per-provider merged read |
| `/patients/[id]` | < 1.2 s | consent gate + decrypt |
| `/billing/[id]` | < 900 ms | invoice + lines + payments |
| Cold first load | < 2.5 s on 4G | desk, wired in practice |

Measurement method: `next build && next start`, Playwright trace timing, and a
`Server-Timing` header on each RPC call. Until a header exists these numbers are
intentions, not measurements.
