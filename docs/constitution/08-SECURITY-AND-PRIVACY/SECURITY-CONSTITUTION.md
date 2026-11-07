# Security and Privacy Constitution

Doc ID: WUMI-SEC-001 · v1.0 · Owner: security function.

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
| No rate limiting on RPCs | abuse | PostgREST-level limit or gateway |
| No session revocation UI | stale device | admin action in `staff.manage` |
| No HIPAA determination | market claim | legal review before US sales |
