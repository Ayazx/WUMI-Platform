# NADRA Nishan Integration

Doc ID: WUMI-HC-007 · v2.0 · Status: **provider unlicensed; substrate built and
tested. No live call is possible and none is claimed.**
Companion: `07-INTEGRATIONS/NADRA-PROPOSAL-ASSESSMENT.md` (the review that
produced this document). Rule of thumb for this file: every line is either
**verified** with a source, **built** with a test, or marked `[UNVERIFIED]`.

## 1. What is now known (verified 2026-11-08)

| Fact | Source |
|---|---|
| Nishan is an **API gateway** with four services: Desktop Bio Verification, Desktop Bio + Data, Contactless Bio, Contactless Bio + Data | official Nishan portal, archived 2023-10-03 |
| Licence requires CNIC holder + registered business + NTN/FTN; documents: company profile, business case, SECP registration, undertaking, agreement, CNIC/NICOP scan | same |
| Published 2023 fee schedule: Rs 15,000 registration, Rs 10,000/yr per service, Rs 5/verification (XML) or Rs 7 (with data), plus tax | same — `[UNVERIFIED as current]` |
| Sandbox host `bioverisyssandbox.nadra.gov.pk`; licence decision 10–15 days | same |
| **Verisys is an OTP-consent web portal** for CNIC/NICOP/POC — not a silent server API | `nadra.gov.pk/verification` |
| BIOSYS matches fingerprint **and photograph**; MBVS adds facial recognition and IRIS; BVS is API-based **batch** biometric | same |
| Verification-service users are subject to 2FA; agreements now include information-security protocols | same |
| NDEL = "secure, standardized API platform for … data sharing across organizations"; Digital ID = verifiable credentials, ID vault, SSO, consent-based sharing | `nadra.gov.pk/digitalIdentity` |
| Wire shape (third-party SDK mirroring the tech-stack page): per-tenant subdomain, `GET /authenticate`, `POST /bioverisys/verify`, `/bioverisyskyc/verify`, `/bioverisyscl/verify`, `/bioverisysclkyc/verify`; body `{citizenNo, fingerprint, fingerIndex}`; response `{code, message, transactionId, fingerList, personalData}` | `github.com/IamFaizanKhalid/nishan-go` — **grade C, unaudited** |
| Numeric codes: 100 ok · 111 fingerprint mismatch · 112 CNIC invalid · 113 service down · 114 CNIC not verified · 117 finger index unavailable · 155/156 test-env limits · 171 balance insufficient · 181–186 key/token/authorisation | same |

**Not verified anywhere:** MBVS product variants, NPVS, PakID TID exchange, QR
verification API, PakID Enterprise, NDEL participation terms, SLA, current
pricing, healthcare as an approved purpose, sub-tenancy.

Two environment facts, recorded because they constrain who can do the next step:
`nadra.gov.pk` returns **403** here, and `nishan.nadra.gov.pk` answers
*"service not available in your region"*. The portal is geo-fenced. The
onboarding work must be done from Pakistan.

## 2. What is built in Wumi (verified by test)

Migration `20261111000133_identity_verification.sql` + `tests/identity_verification_test.sql`
(20 assertions, green):

| Piece | State |
|---|---|
| `patient_identifiers.verification_status` (`unverified`/`pending`/`verified`/`failed`/`expired`) + `verified_at` | built |
| `identity_providers` registry, `identity_services` registry | built; `mock` enabled, `nadra_nishan` **disabled** |
| `identity_verifications` event log: org-attributed, idempotent per `(organization_id, request_id)`, unique `(provider_code, provider_transaction_id)`, `cost_minor`, `consent_id`, `failure_class` | built, audited by the standard row trigger |
| `api_start_identity_verification` | built — permission, provider-enabled, identifier-present, consent rules, idempotent replay, never downgrades `verified` |
| `api_record_identity_verification` | built — **adapter only** (JWT role `service_role`), terminal-state protection, `unavailable` leaves identifier state untouched |
| `api_list_identity_verifications` | built — permission-checked, writes a `READ` audit row the patient can see |
| `consents.purpose` (`records.share` \| `identity.verify`) | built — one consent engine, not a second store |
| Adapter implementation (HTTP client, credential, retry, circuit breaker) | **not built** — blocked on §3 |

## 3. Blocking prerequisites (unchanged, now itemised)

1. Licence and eligible service set confirmed in writing (§1 has the checklist).
2. Sandbox credentials + a fixed test-CNIC set with deterministic outcomes.
3. Current commercial terms (per call or per success; quota; support).
4. Written confirmation that Wumi may verify patients of its customer facilities
   (assessment **N-3**).
5. Required consent wording, and whether a Wumi-recorded consent satisfies it.
6. Retention/restriction rules on returned `personalData`.
7. Legal review of NADRA Ordinance 2000 §4(j)/28–30 and PECA 2016 obligations for
   an intermediary (`[PENDING LEGAL]`).

Until 1–4 exist, the `nadra_nishan` provider row stays `disabled` and
`api_start_identity_verification` refuses it with `verification_unavailable`.
That refusal is the honest state of the integration.

## 4. Adapter contract (design fixed; transport is the only open part)

```
client ── api_start_identity_verification ──► identity_verifications (pending)
                                                      │
                        adapter (server-side, secret in Vault)
                          ├─ select service row; refuse if disabled
                          ├─ POST provider operation with the provider credential
                          ├─ map response → {status, failure_code, failure_class,
                          │                  transaction_id, cost_minor}
                          └─ api_record_identity_verification(event, outcome)
                                                      │
                                                      ▼
                              identifier state + audit row (trigger)
```

Non-negotiables:

- **NADRA-01** unverified is never displayed as verified (ID-06).
- **NADRA-02** no raw biometrics stored by Wumi; only the verdict and a reference.
  The adapter must not log request bodies.
- **NADRA-03** the provider's own credential; never a human user's session.
- **NADRA-04** every attempt is audited, including failures and outages.
- **NADRA-05** the adapter can be disabled by configuration; registration still
  works.
- **NADRA-06** a biometric method requires a recorded `identity.verify` consent; a
  citizen's own OTP or a human decision is its own evidence.
- **NADRA-07** verification is **never** queued offline. It is a billed external
  call with a consent event attached; the offline state is `pending`, not a replay.
- **NADRA-08** an outcome writes only the verification event and the identifier's
  state — never a name, date of birth, or any clinical field (ADR-0010).
- **NADRA-09** every attempt is attributed to the requesting facility, and
  `cost_minor` is recorded, so a busy desk cannot spend invisibly.

## 5. Failure mapping (from the grade-C code table — confirm before production)

| Provider code | Class | Wumi state | User sees |
|---|---|---|---|
| 100 | success | `verified` | "Identity verified" |
| 111, 114 | permanent | `failed` | "The details did not match the national record" |
| 112, 117, 151–153 | permanent (input) | `failed` | "Check the CNIC / finger used and try again" |
| 113, 500, timeout | retryable | `unavailable` | "Could not reach the verification service — record saved as unverified" |
| 155, 156 | test-env | `failed` | development only |
| 171 | retryable (billing) | `unavailable` | "Verification service unavailable" + operational alert |
| 181–186 | permanent (config) | `unavailable` | never shown to the patient; alerts engineering |

`[UNVERIFIED]` — the table is derived from a third-party SDK, not from NADRA.
It becomes authoritative only when §3.2 is satisfied.

## 6. Acceptance (not met — blocked on §3)

1. §3 items 1–7 recorded with source and date.
2. Adapter built, exercised against the sandbox, disabled by default.
3. Verification status honest in every UI that shows identity.
4. Failure path exercised: provider down → registration completes as `unverified`.
5. Cost per attempt visible to the facility admin.
6. No request body containing a biometric ever reaches a log (test, not review).
