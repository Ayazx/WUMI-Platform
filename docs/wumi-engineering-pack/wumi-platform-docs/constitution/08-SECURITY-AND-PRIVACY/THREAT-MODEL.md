# Threat Model

Doc ID: WUMI-SEC-002 · v1.0 · Status: in force · Owner: security function.
Method: STRIDE per subsystem, then attack trees for the three scenarios that
would end the company, then a risk register with owners and verification.

## 1. Adversaries we design against (ranked by likelihood × impact)

| # | Adversary | Capability assumed | Why plausible |
|---|---|---|---|
| A1 | Curious insider (receptionist, nurse, lab tech) | valid login, `aal2`, sees one facility | healthcare's most common breach vector |
| A2 | Stolen phone with a live session | device, unlocked app, session cookie/refresh token | staff carry phones into wards |
| A3 | Malicious or careless integration partner | a valid API credential, replay ability | lab/payment adapters will exist |
| A4 | External attacker with a leaked key | publishable key is public by design; service-role key is the prize | keys end up in bundles, logs, screenshots |
| A5 | Patient attempting to read another patient's record | own valid patient session | the highest-frequency support ticket in every EHR |
| A6 | Ransomware / destructive insider | DB write access | out of engineering control; mitigated by backup |

Explicitly out of scope at this stage: nation-state supply-chain compromise,
physical coercion of staff, and side-channel attacks on the host. Stating this
prevents security theatre.

## 2. Trust boundaries

```
handset (Flutter)  ─┐
desk browser       ─┼─► GoTrue (auth, MFA) ─► PostgREST ─► api_* (SECURITY DEFINER)
integration adapter┘                                        │
                                                            ▼
                                                   PostgreSQL + vault keys
```

1. **Device → network**: untrusted. TLS; nothing sensitive in the URL (S-07).
2. **Network → PostgREST**: authenticated JWT, but the JWT is *not* the authority
   — `authz.has_permission` reads membership at call time.
3. **RPC → tables**: trusted only because the function checks authority first.
4. **Tables → vault**: `authz.decrypt_phi` is the only decrypt path.
5. **Adapter → RPC**: untrusted payload; must map into an `api_*` call.

## 3. STRIDE by subsystem

### 3.1 Authentication (GoTrue + TOTP)

| Threat | Control today | Residual |
|---|---|---|
| Spoofing: password-only login | TOTP required, `aal2` gate in middleware; `authz.record_login_attempt/success` | SMS/email fallback not enabled — good |
| Tampering: factor enrolled by attacker | enrolment requires an authenticated session; `security_events` records `mfa_enrolled` | no re-auth before enrolment |
| Repudiation: "I did not log in" | `auth_attempts` + `security_events` | IP is stored, device fingerprint is not |
| Info disclosure: user enumeration | GoTrue returns generic errors | timing differences unmeasured |
| DoS: credential stuffing | `auth_attempts` recorded; lockout via `authz.admin_unlock_user` | **no per-IP throttle at the edge** (G-30) |
| Elevation: suspended user keeps access | `authz.is_active` checked inside RPCs; suspension sets `user_coarse_roles.status` | a live JWT still works for tables that do not call `is_active` |

### 3.2 Authorization

| Threat | Control | Residual |
|---|---|---|
| Spoofing a role | role resolved from `facility_memberships`, never from a client claim | none known |
| Tampering with permissions | `role_permissions` + `user_permission_overrides`; **deny wins** | an admin who can write overrides can grant themselves anything — see §4 A1 |
| Repudiation | `authz.audit_row` on every clinical/financial write | permission changes are audited only if they go through `admin_set_override` |
| Elevation: cross-facility read | every cross-facility RPC requires `p_organization_id`; NULL raises | RPCs that omit the argument by mistake would widen — the pgTAP negatives catch the ones written |
| Elevation: patient reading a chart | RLS `is_patient_self` / `has_patient_access`; `p_*_select` policies | policy coverage is tested by the audit-coverage gate, not by a policy-diff gate |

### 3.3 Clinical data at rest

| Threat | Control | Residual |
|---|---|---|
| Info disclosure: DB dump | 18 `*_cipher` columns via `pgp_sym_encrypt`, key in `vault.secrets` | unencrypted columns still leak: names, birth dates, appointment times, invoice totals, `app_id` |
| Tampering: silent edit of a signed note | append-only `encounter_addenda`; audit trigger | a direct SQL actor with table privileges can still write (no WORM storage) |
| Repudiation: who changed the note | `authz.audit_log` with actor, old/new JSON | `old_data/new_data` are plaintext JSON — a cipher column's *ciphertext* is logged, which is correct |
| Info disclosure: logs | no PHI logging rule (OBS-02); ciphertext only | one careless `console.log(note)` would break it; no automated check (G-31) |

### 3.4 Patient identity

| Threat | Control | Residual |
|---|---|---|
| Spoofing: someone else's CNIC | CNIC never stored in plaintext; `value_cipher` + `cnic_blind_index` with a vault pepper | whoever holds the pepper can enumerate CNICs offline |
| Info disclosure: CNIC in a URL or screenshot | lookup takes digits in a body/query over TLS; UI masks to last 4 (WF-10) | browser history still holds the typed CNIC on a shared desk |
| Tampering: merging the wrong patients | merge not implemented (ID-07) | a manual mistake is possible and unaudited |
| Elevation: claiming another's record | `patient_claim_codes` (HMAC pepper), one-time consumption | code sharing by the patient is a social problem, not a technical one |

### 3.5 Money

| Threat | Control | Residual |
|---|---|---|
| Tampering: editing a paid invoice | no client write policy; RPC refuses lines after issue; void blocked once paid | a super_admin with SQL access can still do it — audited only if through an RPC |
| Repudiation: "I never took cash" | `payments` row + audit + rails entry | no receipt document yet (G-04), so the patient has no counterpart |
| Info disclosure: patient sees the org ledger | `api_list_invoices` gated on `billing.manage`; tested negatively | none known |
| DoS: double submit | server-side transaction + unique constraints | no idempotency key on `api_record_payment` — a retried request could double-charge (G-32) |

### 3.6 Session and device

| Threat | Control | Residual |
|---|---|---|
| Stolen phone | TOTP is on the same device for most users; step-up password for dispense | no device binding, no remote revoke UI (G-19) |
| Session fixation | `@supabase/ssr` httpOnly cookies, server-side refresh | none known |
| Token in URL | rule S-07; no token-bearing links exist | unverified by a lint rule |
| Offline queue theft | queue holds only 4 safe ops | **plaintext drift DB** (G-26) |

## 4. Attack trees for the three company-ending scenarios

### AT-1 Insider reads a celebrity patient's chart

```
Goal: read a chart the actor has no consent for
├── A. use their own login on a clinical screen
│   ├── has_patient_access? ── no consent ──► denied (tested)
│   └── break_glass? ── reason ≥10 chars, max 3/hour, audited, patient sees it
├── B. ask a colleague with access ── social, undetectable by design
├── C. export via a lab/pharmacy inbox ── inbox RPCs scope to the caller's facility
└── D. read the audit log to learn what others saw ── audit.view permission required
Residual: B. Mitigation is organisational (access review), not code.
```

### AT-2 Cross-tenant data leak through a new RPC

```
Goal: read facility B's rows while employed at facility A
├── A. call a list RPC without p_organization_id ── NULL raises invalid_argument
├── B. call with facility B's id ── has_permission(perm, B) is false → denied
├── C. read a table directly ── RLS policy checks membership
└── D. exploit a new RPC that forgot the check
    └── mitigation: pgTAP negative per new RPC + review checklist
Residual: D until every RPC has a negative test. That is a measurable target,
not a promise: count RPCs with a cross-tenant negative (currently 7 of 127).
```

### AT-3 Service-role key leak

```
Goal: full database access
├── A. key in a client bundle ── publishable key only; service key never shipped
├── B. key in a repo ── no secret scanning yet (G-09)
├── C. key in a log/error ── rule S-05, unenforced
└── D. key in an integration adapter ── adapters do not exist yet; rule S-08
Residual: B and C. Both are cheap to close; both are open today.
```

## 5. Risk register

| ID | Risk | Sev | Owner | Mitigation | Verification |
|---|---|---|---|---|---|
| R-01 | Service-role key leaks via repo/log | Critical | Eng | secret scanning in CI, key rotation runbook | CI gate + rotation drill |
| R-02 | Insider over-read | High | Clinical governance | consent gates, break-glass limits, access review | monthly access review record |
| R-03 | No global rate limit on RPCs | High | Eng | edge/gateway limit | load test showing 429 |
| R-04 | Plaintext offline queue on a stolen device | High | Mobile | encrypt drift DB from keystore (G-26) | filesystem copy unreadable |
| R-05 | No receipt for a cash payment | Medium | Eng | receipts (G-04) | patient-facing document exists |
| R-06 | Double charge on retry | Medium | Eng | idempotency key on payment (G-32) | pgTAP duplicate replay |
| R-07 | CNIC enumeration with the pepper | Medium | Eng | pepper in vault, never in app | key access audit |
| R-08 | No restore rehearsal | Critical | Eng | G-05 | timed restore into scratch DB |

Severity is impact-if-realised, not likelihood. A Critical with an open
mitigation is not "accepted"; it is unfinished.

## 6. What this model does not cover

- Host/container hardening, OS patching, and Docker image provenance.
- Supply chain (npm/pub package compromise) beyond dependency audit.
- Physical security of clinic hardware.
- Regulatory breach-notification obligations — see `PRIVACY.md`, which is
  `[PENDING LEGAL]` and must not be guessed.
