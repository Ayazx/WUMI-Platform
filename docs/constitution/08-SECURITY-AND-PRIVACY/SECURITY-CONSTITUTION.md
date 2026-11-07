# Security and Privacy Constitution

Doc ID: WUMI-SEC-001 · v1.1 · Owner: security function.

**Document set.** This file is the top-level policy. Detail lives in:

| File | Covers |
|---|---|
| `THREAT-MODEL.md` | adversaries, trust boundaries, STRIDE per subsystem, attack trees, risk register |
| `ACCESS-CONTROL.md` | roles, permissions, evaluation order, deny-wins, break-glass, step-up |
| `ENCRYPTION.md` | key hierarchy, the 18 encrypted columns, what is *not* encrypted, weaknesses E-06…E-12 |
| `TENANT-ISOLATION.md` | facility scoping, verified negatives, why the record is patient-scoped |
| `PRIVACY.md` | consent model, notice versions, legal questions `[PENDING LEGAL]` |
| `DATA-GOVERNANCE.md` | ownership, lifecycle, retention (draft), residency |
| `INCIDENT-RESPONSE.md` | severities, four runbooks, postmortem template |

## Threat model in one paragraph

The adversary we design against is a curious insider with a valid staff login, a
stolen phone with a live session, and a partner integration that can be replayed.
Nation-state infrastructure attack is out of scope for this stage; insider
over-read and session theft are in scope and already have controls.

## Controls that exist (verified)

| Control | Where |
|---|---|
| Password + TOTP, `aal2` required for staff | GoTrue + `middleware.ts` gate |
| Session in httpOnly cookies, refreshed server-side | `@supabase/ssr` |
| RLS on every PHI table (60/60) | `p_*` policies |
| Authority helpers, not JWT claims | `authz.has_permission`, `is_active`, `current_role_at` |
| PHI encrypted at rest (`*_cipher`) | `authz.encrypt_phi` / `decrypt_phi` |
| Patient-held vault: PIN, grants, blocks | `vault_items`, `vault_grants`, `vault_pin` |
| Break-glass with written reason, audited | `api_break_glass_access` |
| Step-up password for dispensing | `p_stepup_password` |
| Append-only audit of every clinical/financial write | `authz.audit_log` |
| Money tables unwritable by clients | no write policies |
| Suspension kills access without deleting membership | `authz.is_active` |

## Rules

- S-01 A control MUST be enforced server-side. Hiding UI is not a control.
- S-02 A new PHI column MUST be `*_cipher`. A plaintext clinical column is a
  defect, not a shortcut.
- S-03 A new read path MUST audit the read (one row, one correlation id).
- S-04 An override (allergy, interaction, break-glass, overbook) MUST record who,
  when, and why — and the reason MUST be non-empty.
- S-05 Secrets MUST NOT appear in logs, error messages, or test fixtures. Dev TOTP
  secrets are explicitly dev-only and marked so in `seed.sql`.
- S-06 A dependency with a known critical CVE MUST be upgraded or removed before
  the next release.
- S-07 Access tokens MUST NOT be placed in URLs.
- S-08 Any new integration MUST authenticate as itself (own credential, own
  scope), never as a human user.

## Privacy rules

- P-01 Collect the minimum needed for care. A field without a clinical or billing
  purpose is not collected.
- P-02 Consent is scoped (whole record, encounters, labs, prescriptions) and
  revocable; revocation takes effect on the next read, not on the next login.
- P-03 A patient can see who accessed their record and why
  (`api_get_my_access_history`).
- P-04 De-identification for research is not built. Until it is, no clinical data
  leaves the tenant for research purposes.
- P-05 Cross-border processing is a legal decision, not an engineering default.
  Status: `[PENDING FOUNDER/LEGAL]`.

## Known gaps (tracked, not hidden)

| Gap | Risk | Next step |
|---|---|---|
| No secret scanning in CI | leaked key | enable on both repos |
| No dependency audit job | CVE drift | `npm audit`/`flutter pub outdated` gate |
| Local dev uses publishable key in `.env.local` | low (local) | keep out of hosted envs |
| No platform-wide rate limiting | abuse | only 3 search RPCs and break-glass have limits; add an edge/gateway limit (G-30) |
| No session revocation UI | stale device | admin action in `staff.manage` |
| No HIPAA determination | market claim | legal review before US sales |

## Healthcare-specific security requirements

Generic web security is not sufficient for clinical software. These are the
additional requirements, each tied to a failure mode that harms a patient.

- **HS-01 Wrong-patient prevention.** Every write that takes a patient id
  re-resolves access for that patient inside the same transaction. A UI that
  carries a patient id across screens is not evidence of identity.
- **HS-02 Safety checks cannot be bypassed silently.** An allergy or interaction
  refusal requires an actor, a timestamp, and a non-empty reason, stored
  encrypted (`medication_dispenses.interaction_override_reason_cipher`).
- **HS-03 A signed clinical fact is immutable.** Corrections are addenda
  (`encounter_addenda`), never UPDATEs. A schema change that allows rewriting a
  signed note is rejected.
- **HS-04 Step-up for high-risk actions.** Dispensing requires a password
  re-entry; `authz.security_events` records requested/granted/denied.
- **HS-05 Break-glass is loud.** Reason ≥ 10 chars, ≤ 3 per actor per hour,
  audited, and visible to the patient. No silent emergency access.
- **HS-06 Result provenance.** A result that is imported, calculated, or
  AI-suggested must be distinguishable from a human-entered, signed result
  (`provenance`).
- **HS-07 Minimum data on a shared desk.** Full CNIC is never rendered on a
  workstation (WF-10); a list never shows a bare name without an identifier
  suffix.
- **HS-08 No PHI in logs, error text, or analytics.** Log a record id, never a
  name, note, result value, or medication name (OBS-02).
- **HS-09 Offline queues never carry clinical decisions.** Only four safe,
  idempotent operations are eligible (OFF-01); a queued dispense or encounter
  would replay a stale safety decision.
- **HS-10 Device loss is a clinical event.** A stolen device with a live session
  can read charts; session revocation must exist before scale (G-19), and the
  offline queue must be encrypted at rest (G-26).
- **HS-11 De-identification is a precondition for research use.** Until it
  exists, no clinical data leaves the tenant for research or model training
  (P-10).
- **HS-12 Security controls are tested negatively.** A control without a test
  asserting the denial is an intention (AC §7).

## Verification of this document set

| Claim | How it was verified |
|---|---|
| 18 `*_cipher` columns | `information_schema.columns` query, 2026-11-07 |
| 3 vault secrets | `select name from vault.secrets` |
| 9 roles / 13 permissions | `authz.valid_roles`, `authz.permissions` |
| audit log append-only | `audit_log_no_mutate` + `audit_log_no_truncate` triggers |
| break-glass limit | `api_break_glass_access` body: 3 per rolling hour, reason ≥ 10 |
| deny wins | `authz.has_permission` body, deny branch |
| suspension fails closed | `authz.is_active` returns `status = 'active'`, default `pending` |
| 8 isolation negatives | named test files in `TENANT-ISOLATION.md` §4 |
