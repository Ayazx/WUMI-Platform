# NADRA Proposal Assessment

Doc ID: WUMI-INT-006 · v1.0 · Reviewed 2026-11-08
Subject: *Wumi Health × NADRA / Nishan Pakistan — National Identity & Data
Exchange Integration Proposal* (Nov 2026, internal, 16 sections + appendices)
Reviewer stance: adversarial. The proposal was treated as an architectural
submission from a third party, not as a plan to implement.

**Verdict: sound in direction, unsound in its factual base, over-built in its data
model, and correct on the one thing that matters most — that Wumi must own its own
patient identity. Accept the architecture, reject the catalogue, defer the
products, negotiate three specific changes with NADRA.**

---

## 1. Evidence base (what this review can and cannot stand on)

| Grade | Source | Date | What it establishes |
|---|---|---|---|
| **A** | `nadra.gov.pk/verification` (official, retrieved through a text mirror; direct fetch returns 403 from this environment) | 2026-11-08 | Verisys is an **OTP-consent web portal** for CNIC/NICOP/POC; BIOSYS matches fingerprints **and photograph**; MBVS adds **facial recognition and IRIS**; **BVS** is API-based *batch biometric*; verification users are subject to **2FA**; agreements now include information-security protocols |
| **A** | `nadra.gov.pk/digitalIdentity` (official, text mirror) | 2026-11-08 | Digital ID = verifiable credentials; **NDEL** = "secure, standardized API platform for … data sharing across organizations"; features: ID vault, SSO, verifiable credentials, consent-based sharing |
| **A−** | `nishan.nadra.gov.pk` archived 2023-10-03 (official portal, Wayback) | 2023-10-03 | Nishan is an **API gateway with four services**: Desktop Bio Verification, Desktop Bio + Data, Contactless Bio, Contactless Bio + Data. Licence eligibility: CNIC holder, registered business, NTN/FTN. Documents: company profile, business case, SECP registration, undertaking, agreement, CNIC/NICOP scan. Published fee schedule: registration **Rs 15,000** one-time, licence **Rs 10,000/yr per service**, **Rs 5/verification** (Bio/XML), **Rs 7/verification** with returned data, plus tax. Sandbox host `bioverisyssandbox.nadra.gov.pk`. Licence decision **10–15 days**. Contact: Verification Department, NTL, NADRA RHO G-10/4, Islamabad |
| **C** | Third-party Go SDK `github.com/IamFaizanKhalid/nishan-go` (MIT, unaudited, cites `nishan.nadra.gov.pk/tech-stack`) | 2023– | Concrete wire shape: per-tenant subdomain `https://<subdomain>.nadra.gov.pk`; `GET /authenticate` → `access_token`; requests carry `Authorization: <apiKey>` and `Token: <accessToken>`; `POST /bioverisys/verify`, `/bioverisyskyc/verify`, `/bioverisyscl/verify`, `/bioverisysclkyc/verify`; body `{citizenNo, fingerprint(base64), fingerIndex 1–10}` (+ `mobileNumber`, `latitude`, `longitude`, `imei` for the contactless variants); response `{code, message, transactionId, fingerList[], personalData{name, father_name}}`; numeric code table incl. 100 ok, 111 fingerprint mismatch, 112 CNIC invalid, 113 service down, 114 CNIC not verified, 117 finger index unavailable, 155/156 test-environment limits, 171 balance insufficient, 181–186 key/token/authorisation failures |
| **F** | Nothing found | — | **No** public evidence for: "MBVS – Standard/Generic/Digital Onboarding/Branched Banking/Branchless Banking/Walk-in/POLC/ATM", "NPVS – Kafka status change notifications", "PakID TID-based verification API", "QR Code Verification API", "PakID Enterprise – Online ID Verification", NDEL participation terms, SLA, current pricing, retention obligations |

Two environment facts worth recording because they shaped the review:
`nadra.gov.pk` returns **HTTP 403** to this environment, and
`nishan.nadra.gov.pk` returns *"Currently this service is not available in your
region"* — the portal is geo-fenced. Official developer documentation is
therefore **unreachable, not merely missing**. Everything above came from a
public text mirror or the Wayback Machine.

The 2023 Nishan page also contains obvious template filler (Lorem Ipsum, a
"Starter/Personal/Ultimate" price table of Rs 1,200–5,900 unrelated to
verification). Only the **Fee Structure** table and the **FAQ** are credible, and
both are three years old. Treat pricing as `[UNVERIFIED — 2023 schedule]`.

---

## 2. The proposal's central factual error

§3 presents a "Proposed Service Integration Matrix" of **18 NADRA services**
described as "the services identified in the supplied Nishan Pakistan catalog",
then builds a six-phase roadmap, a service registry, an eligibility model and a
commercial plan on top of it.

**No public source contains that catalogue.** The published Nishan gateway offers
four services, all biometric verification variants. Verisys and BVS are separate
NADRA products on a different page with different access paths (Verisys is a
*portal*, BVS is an API). The financial-sector and pension variants in §3.2/§3.3
are almost certainly real NADRA offerings — to banks and pension controllers —
but they are not Nishan services and Wumi is not an eligible consumer of them.

This matters more than it looks. Three consequences:

1. **Eligibility is not a formality.** Nishan licensing asks for SECP
   registration, NTN, a business case and a signed undertaking. Whether a
   healthcare software vendor may verify *patients of hospitals that are not
   itself licensed* — sub-tenancy — is not answered anywhere public. The
   proposal's Phase 4 (cross-institution network) rests entirely on that answer.
2. **The pricing model in §11 is unanchored.** At the 2023 schedule, Rs 5–7 per
   verification is trivial per patient and material at scale: 1,000
   verifications/day is ~Rs 150k–210k/month. A commercial model built on an
   invented catalogue cannot budget that.
3. **Every "priority" in §3.1 is a guess.** Ranking Verisys "Critical" and MBVS
   "High" without knowing which is purchasable is planning fiction.

**Classification: the §3 matrix is REJECTED as a planning basis.** Replaced in §5
by what is documented, with each row carrying its evidence grade.

---

## 3. Element-by-element verdict

Legend: **A** accept · **M** accept with modification · **R** reject ·
**D** defer pending evidence · **N** requires NADRA confirmation ·
**L** requires legal/contractual determination.

### 3.1 Strategy and framing

| § | Element | Verdict | Reasoning |
|---|---|---|---|
| 1–2 | Wumi owns clinical records and consent; NADRA owns civil identity | **A** | Correct and load-bearing. It is also already Wumi's position (`PATIENT-IDENTITY.md` §1). |
| 2 | "Unified patient identity across institutions" as the headline benefit | **M** | Real, but the *identity* being unified and the *records* being shared are different products with different consent. The proposal says so in §5.3 and then markets them together. Keep them separate in every deck and contract. |
| 16 | Three-layer model (national identity / Wumi healthcare identity / interoperability) | **A** | This is the correct long-term shape and is adopted as ADR-0010. |
| 13 | MVP scope: build identity internally, integrate Verisys + one MBVS path | **M** | Correct instinct, wrong contents: Verisys is an OTP portal, not a server-to-server API; "one MBVS pathway" needs a fingerprint capture device at the desk. MVP becomes: **internal identity substrate now, one verification provider later, whichever is purchasable.** |

### 3.2 Services

| § | Element | Verdict | Reasoning |
|---|---|---|---|
| 3.1 | Service matrix of 18 services | **R** | §2 above. |
| 3A | Verisys as a request/response API where "Wumi receives the permitted verification result" | **M + N** | Verisys is consent-**OTP** based: the citizen authorises on their own registered mobile. That is a *feature* — it produces consent evidence NADRA itself holds — but it changes the reception workflow (patient must have their NADRA-registered phone). The proposal's workflow omits the OTP step entirely. Adopt with the OTP step explicit and a documented fallback when the patient's phone is unavailable. |
| 3B | MBVS as routine "verification before accessing sensitive patient information" | **R** | Turns every clinical read into a biometric ceremony, adds a hard uptime dependency on a third party, and puts a fingerprint reader at reception. Wumi's access control is role + consent + break-glass, audited (`ACCESS-CONTROL.md`). Biometrics for *enrolment* only, never for *access*. |
| 3B | "Do not retain raw biometrics" | **A** | Already NADRA-02. Strengthened: the adapter must not log request bodies (they contain base64 fingerprints). |
| 3C | PakID TID-based remote verification | **D + N** | No public evidence a TID-exchange endpoint exists. The documented contactless flow sends fingerprint + mobile + lat/long + **IMEI** in Wumi's own request body — device identifiers Wumi has no purpose for and must not collect. |
| 3D | QR verification of NADRA credentials, separate from Wumi's QR card | **A** (as a concept) **D** (as a product) | The distinction is correct and important. No public evidence of a QR verification API; Wumi's own card is the only part buildable now. |
| 3.2/3.3 | Banking and pension services | **A** (to exclude) | Correctly excluded. Also: they are not Nishan services, so exclusion costs nothing. |
| 8.3 | Verification statuses: verified / pending / unavailable / failed / expired | **A** | Adopted verbatim as the state machine. `unavailable ≠ failed` is the distinction most systems get wrong. |

### 3.3 Architecture

| § | Element | Verdict | Reasoning |
|---|---|---|---|
| 4 | A dedicated identity & interoperability layer, not per-client code | **A** | Necessary. Implemented as one adapter module + database state, not a new service (§6). |
| 4.2 | "Each NADRA service should have an independent adapter" | **R** | Six adapters for one vendor is six places to fix one auth change. One adapter, one operation per service, selected by a registry row. |
| 4.2 | Service registry with endpoint/auth/permissions/eligibility/price | **M** | The *idea* is right (adding a provider must not be a code change); the fields include things Wumi cannot know per service (eligibility, price) and must not invent. Registry keeps: provider, service, method, status (enabled/disabled), version, notes. Price is configuration, not truth. |
| 4.2 | `verify_identity(patient_id, institution_id, method, consent_ref)` and a standardised response | **A** | Adopted as the internal contract, with one change: the response carries a **verification event id**, not just a status, so every read of "is this patient verified" is traceable to an event. |
| 4.2 | Component 4: Wumi Patient ID `WUMI-P-000001`, CNIC as attribute not key | **M** | The principle is right and already implemented — `patients.id` is a uuid, CNIC is a child row in `patient_identifiers` with ciphertext + blind index. A **new sequential** `WUMI-P-n` identifier is rejected: it adds a second identifier to reconcile, is enumerable, and duplicates the existing `app_id`/record-prefix. Expose the existing patient reference to humans; never mint a second key. |
| 5 | Identity matching, duplicate detection, reversible links, no automatic merge | **A** | Identical to `PATIENT-IDENTITY.md` §4 and gap G-06. The proposal independently reached Wumi's conclusion, which is a good sign. |
| 5.3 | Identity shared, clinical data permission-scoped | **A** | Adopted as the tenant rule (§7). |
| 6 | Wumi QR Health Card carrying a signed opaque token, revocable | **M** | Already exists as `patients.card_token` + `api_lookup_patient`. Adopt revocation/rotation; reject "signed JWT in the QR" until there is a reason — the token is a lookup key, and the authorisation happens server-side, which is stronger than a self-contained credential. |
| 7.1 | `identity_consents` as a separate consent store | **R** | Wumi has `consents` and `pdpb_consents` with revocation semantics that take effect on the next read. A second consent store is two answers to one question. Add purpose scopes (`identity.verify`, `records.share`) to the existing engine. |
| 8.1 | Twelve new tables | **R** (9 of 12) | `patients`, `patient_identifiers`, `healthcare_institutions` (= `facilities`), `institution_permissions` (= `authz.*`), `audit_events` (= `authz.audit_log`), `identity_consents` (see above), `qr_credentials` (= `card_token`), `integration_transactions` (folds into the verification event) all duplicate working, tested structures. Accept only `identity_verifications` (event log) and `identity_providers`/`identity_services` (registry). This is the "do not distort the architecture" test, applied. |
| 8.2 | FHIR mapping | **M** | `Patient`, `RelatedPerson`, `Consent`, `Provenance`, `AuditEvent`, `Organization`, `Practitioner` are right. There is **no FHIR `Identifier` resource** — it is a datatype on `Patient`. And a NADRA response is `Provenance` + `AuditEvent`, not a `Patient` write. |
| 8.3 | Offline: never claim live verification offline | **A** | Correct and now a rule (ID-08). |
| 8.3 | "Verification requests should be queued" | **R** | Each attempt is a **billed** call and a consent event. A queue that replays after reconnect can double-charge and double-consume. Verification is online-only; the offline path is a "verify later" task, explicitly pending. |
| 8 | "FastAPI and TypeScript services" | **R** | Wumi has no Python service and adding one for an HTTP call is unjustified. Adapter lives beside the existing server surface. |
| 9 | Five-phase roadmap | **M** | Phases 0–1 are right and reordered (build identity first). Phases 2–4 collapse into "one provider, when purchasable". Phase 4 (network) is gated on the sub-tenancy answer and on G-06. |
| 14 | Acceptance criteria | **A** | Adopted as-is, with two additions: an adapter outage must be *visible* (§9 acceptance), and every verification must carry cost attribution. |
| 15 | Organisational ownership | **M** | Correct, but "CTO/Engineering" is one person today. Recorded honestly rather than copied. |

---

## 4. Where the two systems actually collide

Four incompatibilities, each analysed three ways (change Wumi / change NADRA /
adapter).

### 4.1 Verisys is a human-consent portal, not a machine API

- **Change Wumi:** accept the OTP step as part of registration. Cost: a patient
  without their NADRA-registered phone cannot be verified at the desk.
- **Change NADRA:** expose a server-to-server variant where the *institution*
  captures a signed consent artefact and NADRA returns the verdict. This is the
  materially better outcome for every healthcare provider, not just Wumi.
- **Adapter:** Wumi can *drive* the portal only by automating a browser, which is
  fragile, unauditable and probably breaches the terms. **Rejected.**

**Recommendation:** Wumi-side OTP flow now (it is honest and produces consent
evidence), plus NADRA ask **N-1** below.

### 4.2 Biometric capture requires hardware at the point of care

- **Change Wumi:** require a fingerprint reader at every desk. Cost: capital
  equipment, drivers on Flutter Desktop, training, hygiene, and a new biometric
  data path through Wumi's servers.
- **Change NADRA:** already solved this — the **contactless** endpoints let a
  phone capture the fingerprint. But the documented request body requires Wumi to
  send the raw fingerprint **plus mobile number, lat/long and IMEI**.
- **Adapter:** cannot remove fields the provider demands.

**Recommendation:** no biometric path in the MVP. If pursued, use contactless and
negotiate **N-2** (drop IMEI/lat-long; accept a device attestation instead).

### 4.3 Wumi's tenancy model is not NADRA's

Wumi: one patient identity across organisations, clinical rows scoped to an
organisation, one consent engine. NADRA: a licence per legal entity, per service,
with verification attributed to that entity.

- **Change Wumi:** attribute every verification to the requesting facility, not to
  Wumi. Cheap, correct, and already how billing is scoped.
- **Change NADRA:** allow a licensed integrator to verify on behalf of named
  downstream facilities (sub-tenancy), with per-facility attribution in the
  response.
- **Adapter:** can attribute internally but cannot make an unauthorised
  verification lawful.

**Recommendation:** Wumi-side attribution now; **N-3** is the single most
important commercial question in the whole programme.

### 4.4 Verification is a paid, non-idempotent external call

- **Change Wumi:** model it as an event with a client request id, never as a
  column update.
- **Change NADRA:** expose idempotent replay by client request id. Unlikely.
- **Adapter:** owns deduplication and a per-facility daily cap.

**Recommendation:** adapter-side idempotency + cost metering, Wumi-side.

---

## 5. Documented capability set (replaces §3 of the proposal)

| Capability | Access path | Evidence | Wumi use | Status |
|---|---|---|---|---|
| Desktop biometric verification (fingerprint + photo) | Nishan API `POST /bioverisys/verify` | A−, C | High-assurance enrolment where a reader exists | `D` — licence + sandbox |
| Desktop biometric + returned particulars | `POST /bioverisyskyc/verify` → `personalData{name, father_name}` | C | Enrolment with name prefill | `D` — and see §7.4 on overwriting |
| Contactless biometric (± particulars) | `POST /bioverisyscl[kyc]/verify` | C | Mobile self-verification | `D` — needs N-2 |
| Verisys (CNIC/NICOP/POC, OTP consent) | Web portal | A | Front-desk verification | `D` — access path unclear |
| BVS (batch biometric) | API | A | Backfill of an existing patient list | `R` for MVP — batch biometric over a patient roster is a different risk class |
| PakID SSO | Portal / OIDC-like | A | Patient sign-in to the Wumi app | `D` — attractive, unverified |
| NDEL | Standardised API platform | A | Future cross-agency exchange | `D` — participation terms unknown |
| MBVS facial/IRIS, TID, QR, "Enterprise online ID" | — | **F** | — | `N` — must be confirmed before planning |

---

## 6. Adapter design (accepted, minimal)

One module, three responsibilities, zero new services:

```
client (Flutter | workstation)
   │  api_start_identity_verification(patient, identifier, method, consent)
   ▼
Postgres  ── identity_verifications (event, unique request id) ──┐
   │                                                             │
   │  adapter (server-side function, holds the provider secret)   │
   ▼                                                             │
provider SDK ──► NADRA                                        audit_log
   │                                                             │
   └─ api_record_identity_verification(event, outcome, code) ────┘
```

Rules: the provider credential lives in Vault, never in a client (S-08); the
adapter is disabled by configuration and registration still works (NADRA-05);
request bodies are never logged (they may contain biometrics); every attempt,
including failures, writes an audit row (NADRA-04); the adapter cannot write
clinical or demographic fields — only the verification event and the identifier's
verification state.

---

## 7. Wumi-side changes this review produced

1. **ADR-0010** — identity is provider-independent: the patient record never
   depends on a national provider being reachable, licensed, or correct.
2. **ADR-0011** — the adapter is a module, not a microservice.
3. `patient_identifiers.verification_status` + `verified_at` (was absent).
4. `identity_providers` + `identity_verifications` (event log, idempotent,
   org-attributed, cost-metered).
5. Three RPCs: start / record / list — all permission-checked, all audited.
6. A mock provider so the whole path is testable with no NADRA access.
7. Rules ID-08…ID-13 in `PATIENT-IDENTITY.md`.
8. Verification is **never** queued offline; the offline state is `pending`.

### 7.4 On returned particulars (the lock-in trap)

`bioverisyskyc` returns `name` and `father_name`. The tempting move — overwrite
the patient's name with NADRA's — is **rejected**. A NADRA name is an *assertion
by a third party at a point in time*, not a clinical fact, and it disagrees with
what the patient told the receptionist often enough to matter (transliteration,
married names, spelling). Wumi stores the assertion in the verification event and
surfaces the disagreement for a human to resolve. Silent overwrite is a data-loss
bug with a government letterhead.

---

## 8. NADRA-side proposals (for discussion, not assumed)

Each is written to be sendable. None is a demand; all are optional to Wumi's
ability to operate, and each states the benefit to NADRA.

### N-1 — Institution-consented verification (server-to-server)

- **Current limitation:** Verisys requires the citizen to complete an OTP on their
  own phone; there is no machine path for a provider acting on a signed consent.
- **Desired behaviour:** an endpoint accepting `{consent_artefact, identifier,
  purpose_code, requesting_entity, downstream_entity}` and returning a verdict +
  transaction id.
- **Proposed modification:** add a service to the Nishan gateway, or expose the
  existing Verisys verification step behind a client-credentials grant.
- **Benefit to Wumi:** verification works when the patient's phone is unavailable;
  auditable consent instead of a spoken OTP.
- **Benefit to NADRA:** every healthcare provider needs this; it converts a
  citizen-facing portal into an institutional service without weakening consent
  (the consent artefact is *stronger* evidence than a typed OTP).
- **Security/privacy:** consent artefact signed by the requesting entity, scoped to
  one identifier and one purpose, single-use, expiring; no biometric data.
- **Backward compatibility:** additive service; existing portal unchanged.
- **Migration:** none for NADRA; Wumi adds an adapter operation.
- **Essential or optional:** essential for a front desk that must not be blocked;
  optional for the pilot (OTP works).
- **How to present:** as a healthcare-sector requirement with a named pilot
  hospital, not as a vendor preference.

### N-2 — Contactless verification without device identifiers

- **Current limitation:** the contactless request body requires `imei`, `latitude`,
  `longitude`, `mobileNumber`.
- **Desired behaviour:** accept `{citizenNo, fingerprint, fingerIndex}` plus an
  opaque device-attestation token.
- **Proposed modification:** make the four fields optional, or accept a signed
  attestation in their place.
- **Benefit to Wumi:** stops Wumi collecting device identifiers it has no purpose
  for, which is a data-minimisation requirement, not a preference.
- **Benefit to NADRA:** removes a fields-per-request privacy liability and makes
  the API usable by any app-store-distributed client.
- **Security/privacy:** attestation preserves the anti-replay intent of IMEI
  without retaining a hardware identifier.
- **Backward compatibility:** optional fields — existing clients unaffected.
- **Migration:** none.
- **Essential or optional:** optional; blocks only the contactless path.
- **How to present:** as alignment with NADRA's own "revamped APIs to ensure data
  privacy" statement.

### N-3 — Named downstream entities under one licence

- **Current limitation:** licences are per legal entity; nothing published says a
  licensed integrator may verify on behalf of its customer facilities.
- **Desired behaviour:** a licence that names downstream facilities, with each
  verification attributed to the facility in the response and in NADRA's records.
- **Proposed modification:** a sub-entity field on the licence and on the request;
  per-entity reporting.
- **Benefit to Wumi:** the entire multi-tenant product is lawful without every
  clinic signing its own NADRA agreement.
- **Benefit to NADRA:** one agreement and one technical integration per software
  vendor instead of per clinic — strictly less onboarding work and better
  traceability of who verified whom.
- **Security/privacy:** attribution is *stronger* than today's single-entity model
  because NADRA sees the actual data controller.
- **Backward compatibility:** additive; direct licensees unaffected.
- **Migration:** licence amendment.
- **Essential or optional:** essential for Phase 4; the pilot can run as a single
  entity.
- **How to present:** as fraud and accountability improvement — every verification
  traceable to the facility that requested it.

### N-4 — Machine-readable error taxonomy and a sandbox

- **Current limitation:** numeric codes with no published, versioned list; sandbox
  documented as a host, not as a contract with fixtures.
- **Desired behaviour:** published code table with retryability semantics, and a
  sandbox with a fixed test-CNIC set and deterministic outcomes.
- **Benefit to both:** Wumi can build retry/circuit-breaker logic against a
  contract instead of guesses; NADRA stops answering integration tickets.
- **Essential or optional:** essential for a production integration; the code table
  above is already reconstructed from a third-party SDK, which is itself the
  argument.

---

## 9. Sequence: registration with verification (target state)

```
Reception            Wumi DB                    Adapter              NADRA
   │  create patient ──►│                          │                   │
   │                    │ identity_verifications    │                   │
   │                    │  status=pending           │                   │
   │  verify ──────────►│ (consent + perm checked)  │                   │
   │                    │─────────────────────────►│ authenticate       │
   │                    │                          │──────────────────►│
   │                    │                          │◄── access_token ──│
   │  "OTP to your phone"│                         │                   │
   │  patient reads OTP ───────────────────────────►│ verify(+OTP) ────►│
   │                    │◄── outcome + txn id ─────│◄── code/message ──│
   │                    │ status=verified|failed    │                   │
   │                    │ identifier.verified_at    │                   │
   │  "Verified" or "Could not verify — record     │                   │
   │   saved as unverified, you can retry"         │                   │
```

Failure path is the same diagram with `code=113` → `status=unavailable`, retry
allowed, **no** charge assumption, patient still registered.

## 10. Open questions NADRA must answer (blocking, numbered)

1. Which of the four Nishan services may a healthcare software vendor license?
2. Is Verisys available to a non-bank, non-telecom entity, and through what
   interface?
3. May a licensed vendor verify patients of customer facilities (N-3)?
4. Current fee schedule and whether verification is billed per call or per success.
5. Sandbox: credentials, test CNIC set, deterministic failure codes (N-4).
6. Retention: what may Wumi store from a response, for how long, and does the
   returned `personalData` carry restrictions?
7. Does a verification result carry a validity period before re-verification?
8. Required consent wording and whether a Wumi-recorded consent satisfies it.
9. Is NDEL participation open to private healthcare software, and on what terms?
10. Does PakID SSO support third-party relying parties, and via which protocol?

## 11. What this review did **not** do

- It did not contact NADRA, sign anything, or spend anything.
- It did not validate the 2023 fee schedule as current.
- It did not establish that any healthcare use case is an approved purpose.
- It did not implement a live provider. The adapter path is proven against a mock
  and against fixtures built from grade-C wire evidence, which is exactly as far
  as honesty allows without a contract.
