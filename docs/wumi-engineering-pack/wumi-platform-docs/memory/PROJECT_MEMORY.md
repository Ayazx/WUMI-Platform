# Project memory (durable facts — read first, every session)

Last updated: 2026-11-05

## What exists

- **Mobile app:** `Ayazx/WUMI-V1.01` — Flutter 3.44.2, Supabase, 9 seeded roles, staff roles require TOTP (`scripts/dev_totp_codes.sh` prints live codes).
- **Local stack:** `npx supabase@3.0.0 start` in that repo; API `127.0.0.1:64321`, Studio `64323`, Mailpit `64324`.
- **Measured baseline:** 132 migrations · 60 tables all under RLS · 102 policies · 27 audited tables · 999 Dart tests · 1218 pgTAP assertions.
- **Gap analysis:** `WUMI-V1.01/docs/PRODUCT_GAP_ANALYSIS.md` — what the deck promises vs what the code does. Billing (Engine 1) now exists in `…0131`; still missing: payment rails take (Engine 2), research consent/de-identification, market adapters, AI.

## This repo

Monorepo for the workstation/web platform. Empty by design except docs — the first
app (`apps/hospital-web`) is being scaffolded.

## Conventions

- Domain endpoints under `/api/v1/<domain>`; clients never write clinical or financial tables directly.
- Patient ID is Wumi-generated; CNIC/passport are attributes.
- Every schema change is a migration; every state transition is audited.
- Architecture decisions get an ADR before code.
- Money and clinical records are never last-write-wins.

## Known gotchas

- **Next 16 workstation, dev mode:** client components do not hydrate under `next dev`
  on this machine (HMR websocket fails, no hydration, forms fall back to native GET).
  Verify UI behaviour against `npm run build && npx next start -p 3001`.
- Pages that read cookies need `export const instant = false;` (`dynamic` is rejected
  when `cacheComponents` is on).
- The workstation API layer must call the `api_*` RPCs; role checks live there.
  A clinic admin calling `api_lookup_patient` correctly returns `not_authorized` —
  use a clinician account to exercise lookup.
- Emulator on this Intel Mac: API 36 image never boots; use AVD `wumi34` (API 34, 4 GB, 6 cores). Debug builds ANR under load — use release/profile for demos.
- Android emulator reaches the host stack at `10.0.2.2:64321`, not `127.0.0.1`.
- Local GoTrue stores TOTP secrets in `auth.mfa_factors.secret` (dev only, never in a hosted project).
- **`public.encounters` and `appointments` are not clinician-readable by table RLS**
  (`p_encounters_select` is patient-self only; appointments select is gated on
  `is_patient_self` / `is_patient_proxy` / `provider_sees_appointment`), and the
  narrative columns are `*_cipher`. Clinician surfaces read through RPCs:
  `api_get_clinician_summary`, `api_list_patient_encounters`, `api_get_provider_schedule`.
- **`api_lookup_patient` returns `{found, patient_id, app_id, given_name, …}`** — not a
  patient row, and `patient_id` (not `id`) is the key. A 13-digit CNIC must be digits
  only (dashes return `found:false`); the `WMH-…` health-card number is a record id,
  while `card_token` is an opaque scanned value.
- Slot grouping by clock time is wrong: availability windows are contiguous blocks
  (09:00–13:00 + 17:00–20:00 here), so render one ordered grid instead of buckets.
- `api_get_provider_schedule` defaults its window to the **facility-local day**, which is
  what a front desk means by "today" — do not compute `from`/`to` in UTC yourself.
- `api_lookup_patient` is clinician-only, so the front desk cannot resolve a patient by
  CNIC. Billing therefore opens from the queue's **Bill** action (patient + appointment
  come from the visit), not from a CNIC box on the billing screen.
- `auth.mfa_factors` is seeded by `supabase/seed.sql` with fixed dev TOTP secrets, so a
  `supabase db reset` no longer leaves staff unable to reach aal2. Codes:
  `wumi-health/scripts/dev_totp_codes.sh` or `apps/hospital-web/scripts/dev-totp.mjs <email>`.
- Billing RPCs gate on `billing.manage`; only `clinic_admin`, `hospital_admin` and
  `super_admin` hold it. A doctor may read a patient's invoice, never the org ledger.
- `api_dispense_medication` requires (a) a step-up password, (b) a unit that matches the
  prescription (`dose_unit` when `dispense_unit` is null) and (c) for blocked
  interactions, the full per-interaction ack payload — a bare note is refused with
  `contraindicated_blocked`. Lab/pharmacy inbox RPCs scope to the caller's own facility,
  so `p_organization_id` on accept is a courtesy, not the gate.

- **Colour literals are a build failure.** `npm run lint` also runs
  `scripts/check-tokens.mjs`, which refuses any Tailwind palette shade (`red-300`) or
  hex colour in `src/` outside `globals.css` (G-75). Use `text-danger`,
  `bg-success-surface`, `bg-warn-surface`, `bg-accent-surface`.
- **Design tokens live in `apps/hospital-web/src/app/globals.css`** as CSS custom
  properties exposed through Tailwind's `@theme inline` (`bg-surface`, `text-ink-3`,
  `border-line`, `bg-warn-surface`, …). No hex literal outside that file. Three
  primitives: `components/ui/button.tsx`, `banner.tsx`, `status-badge.tsx`.
- **Every refusal code the workstation's RPCs can raise has a sentence** in
  `src/lib/errors.ts` — 34 codes from the RPC bodies plus `reauth_required`,
  `step_up_required` and `reason_required` from the authz helpers. The fallback
  still prints the bare code, so a NEW RPC code degrades to "Something went wrong
  (code)". The list was produced by scanning `wumi-health/supabase/migrations` for
  `RAISE EXCEPTION '<code>'` inside each function the workstation calls; it is
  hand-maintained and cross-repo, so nothing enforces it.
- **Refusal codes are rendered as sentences by `src/lib/errors.ts`.** The RPC raises
  `P0001` with a stable snake_case code (`not_authorized`, `invalid_argument`,
  `contraindicated_blocked`, …); the UI shows a human sentence plus the code in
  parentheses. Never print the bare code.
- **Stale chunk = 500 on `/_next/static/chunks/*.js` → `ChunkLoadError` → no hydration.**
  A `next start` left running from an older build makes every client component look
  dead (a form submit silently reloads the page). Fix: `pkill -f "next start"`, delete
  `.next`, rebuild. Symptom seen 2026-11-07: a client form's submit button stayed
  disabled and Playwright timed out clicking it.
- **Client forms must gate their submit until hydrated** (`useEffect` → `ready`), or an
  unhydrated click reloads the page instead of running the handler. Playwright's
  `click()` waits for `enabled`, so the same guard makes the test stable.
- `/reception` lookup is clinician-only (`api_lookup_patient` needs `encounter.write`),
  so `clinic.admin` gets `not_authorized` there — verified in a browser 2026-11-07.
  That is gap G-28, not a bug to paper over.
- **Ciphertext is row-bound for all 18 `*_cipher` columns** (`wumi1.<tag>.` inside the
  plaintext, enforced by `authz.bind_row_cipher(column)`; the tag is
  `<table>|<row id>|<column>`, and `patient_identifiers` keeps its stricter
  patient+type tag). `authz.decrypt_phi` strips the tag, so readers are unchanged; a
  ciphertext copied onto another row raises `ciphertext_context_mismatch`.
  `authz.phi_binding_report()` measures rows, not columns — and counts only non-NULL
  ciphers, because a table with no ciphertext is not "unbound". Legacy rows bind on
  their next write; `wumi-health/scripts/backfill_phi_binding.sql` does it in bulk
  (`mode=dry_run` first).
- **`api_record_payment` now takes `p_idempotency_key`** (5th arg, default null) and the
  4-arg signature was dropped. A replay returns `replayed: true` and writes nothing.
- **A new public table fails `audit_trigger_gate_test`** unless it has the
  `authz.audit_row()` trigger or is added to that test's non-PHI allow-list with a
  written reason. Add the trigger for anything carrying a patient id.
- **`api_get_invoice` returns payments with `received_at`, not `paid_at`.** A receipt
  that read `paid_at` printed a dash where the time of payment belongs (fixed
  2026-11-12). Check the RPC's own key names before binding a new field.
- **A bill starts as an EMPTY draft.** The workflow is add-line → issue (which freezes
  the lines) → take money; the server refuses to skip a step, and `api_issue_invoice`
  refuses an invoice with no lines. The queue's **Bill** action only creates it.
- **The demo has a reset script**: `wumi-health/scripts/demo-reset.sh`. The Playwright
  write-path tests are real writes, so a database used for a demo must be reset after
  them or the patient record shows `CBC panel E2E-<timestamp>`.
- **The demo itself is a script**: `apps/hospital-web/scripts/demo-walkthrough.mjs`
  signs in for five roles, drives the whole loop and writes 15 asserted screenshots.
  It fails loudly rather than screenshotting a wrong screen. See `docs/DEMO.md`.
- **The demo mutates the seed, so order matters**: reset → `npx playwright test` →
  reset → demo. It books the day's open slots and signs the open encounter; after
  signing the chart is closed to the clinician who wrote it (G-84), so the smoke
  test that expects the encounter form fails on a demo-used database.
- **Access to a chart comes from an open treatment relationship.** Signing a visit
  ends it. This is why the patient page renders "nothing on this patient is visible
  to you right now" rather than an empty chart — an empty chart reads as "nothing
  wrong with this patient", which is the dangerous lie.
- **The encounter form carries `encounterId` and `expectedUpdatedAt`.** Without the
  first, every save minted a new encounter; without the second, two clinicians
  silently overwrote each other (G-65).
- **The e2e workflow is inactive by design** until `WUMI_SCHEMA_TOKEN` +
  `WUMI_SCHEMA_REPO` exist; it reports `::notice::` and skips rather than failing.
