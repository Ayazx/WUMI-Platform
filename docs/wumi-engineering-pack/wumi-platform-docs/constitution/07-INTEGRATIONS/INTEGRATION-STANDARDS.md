# Integration Standards

Doc ID: WUMI-INT-001 · v1.1 · Status: standards in force, **no adapter is
implemented**. Every integration below is specified, not claimed.

**Document set.** `WHATSAPP-META-API.md` (verified webhook payload, BSUID
identity, 20 rules) · `APPOINTMENT-ORCHESTRATION.md` (what exists vs not, flow,
failure matrix) · `WEBHOOK-STANDARDS.md` (8-step handling order) ·
`EXTERNAL-HEALTHCARE-SYSTEMS.md` (HIS/EHR/LIS/PACS/claims classes, import
quality gates).

## 1. The adapter rule

Every external system enters through one adapter with five parts:

```
provider SDK/HTTP
      │
  [ adapter ]── credential (own identity, S-08)
      │        ├── request builder (canonical → provider shape)
      │        ├── response mapper (provider shape → Wumi domain call)
      │        ├── ledger row (provider, request id, outcome, latency)
      │        └── retry policy (idempotent classes only)
      ▼
  domain RPC (api_*)  ← the only thing allowed to write a domain table
```

- **IN-01** An adapter never writes a domain table directly. It calls an `api_*`
  RPC, so authority, audit, and encryption are unchanged.
- **IN-02** An adapter authenticates as itself, never as a human user.
- **IN-03** Every inbound webhook is verified (signature or shared secret) before
  its body is parsed into anything.
- **IN-04** Every outbound call has a timeout, a retry policy with jitter, and a
  circuit breaker. No unbounded retry.
- **IN-05** Idempotency: outbound requests carry a deterministic key; inbound
  duplicates are dropped by provider message id, not by payload equality.
- **IN-06** Failures land in a dead-letter ledger with the raw payload (PHI
  minimised) so a human can replay without guessing.
- **IN-07** Provider outages degrade a feature; they never block the core
  clinical path. Registration, encounter, and dispense work with every adapter
  down.
- **IN-08** An integration's contract is tested against a recorded fixture, not
  against the live provider, in CI.

## 2. WhatsApp Business Platform (Meta) — specified, not built

Purpose: appointment confirmation, reminders, reschedule, cancellation, and
human handover. **Not** clinical advice.

Constraints that are non-negotiable:

- **WA-01** Opt-in is recorded before the first outbound message, with timestamp
  and source. Opt-out is honoured immediately and permanently.
- **WA-02** Only approved templates may be sent outside a customer-service
  window. A template's approval state is stored, not assumed.
- **WA-03** An appointment is confirmed **only after** the scheduling RPC
  succeeds. A sent message is not a confirmation — this is the classic failure
  mode and it is forbidden here.
- **WA-04** No PHI beyond what the approved template contains. No diagnosis, no
  result values, no medication names in a template body.
- **WA-05** Duplicate-booking prevention lives in the slot RPC (unique constraint
  + transaction), not in the messaging layer.
- **WA-06** Human handover: any message the bot cannot classify, and any patient
  request for a person, escalates to an authorized staff queue with the thread
  attached. A patient is never trapped in a loop.
- **WA-07** Every message stores provider message id, status, and failure reason.
  Delivery status is read from the provider, never inferred.
- **WA-08** Webhook verification, replay protection, and rate limiting are part
  of the adapter, not the handler.

`[PENDING: Meta app review, phone number registration, template approvals — all
require founder action and business verification.]`

## 3. Payment rails

Today: cash, card, transfer, wallet recorded inside `api_record_payment`, with a
2.5% rails accrual written to `rails_entries`. No external payment provider is
integrated.

- **PAY-01** A provider payment is recorded only after a verified provider
  confirmation (signed webhook or server-side status fetch), never on a client
  redirect.
- **PAY-02** Provider fee is stored as a separate `rails_entries` row with the
  provider and rate used, so the 2.5% assumption is auditable per payment.
- **PAY-03** Reconciliation is a batch job with a report: provider settlement vs
  `payments`. A mismatch is a defect with an owner, not a rounding note.
- **PAY-04** Refunds are new rows (`payments` negative or a refund record), never
  an update to a settled payment.

## 4. Laboratory and imaging

- **LAB-01** An inbound result is matched to a `service_requests` row by order id
  first, patient identifier second. An unmatched result is quarantined for human
  review, never attached by name similarity.
- **LAB-02** Imported results are `provisional` until a lab professional signs
  them (HC-02).
- **LAB-03** Units are mapped explicitly; an unknown unit rejects the result
  rather than importing a wrong number.
- **LAB-04** HL7 v2 or FHIR depends on the lab's actual capability — verify, do
  not assume.

## 5. Insurance and claims

Absent. When built: coverage is checked before an invoice is issued, a claim is
a separate document referencing the invoice, and a denial never silently voids a
patient balance. `[PENDING: payer list and contract formats.]`

## 6. FHIR R4

Absent as an interface. The internal model is deliberately FHIR-shaped: 12
tables map to FHIR resources (`patients`, `facilities`, `consents`,
`practitioners`, `encounters`, `service_requests`, `diagnostic_reports`,
`observations`, `medication_requests`, `medication_dispenses`, `provenance`,
`appointments`), each carrying a `fhir_extensions` column, all proven by
`supabase/tests/fhir_schema_test.sql` (47 assertions). That makes mapping
tractable but does **not** make the product FHIR-conformant — there is no
validator run, no export, no import, and no profile.

- **FHIR-01** Mapping is one-way until a round-trip test exists.
- **FHIR-02** Every export carries `Provenance` naming the source row and the
  actor.
- **FHIR-03** Validation runs against the official validator in CI; a profile
  claim without a validator run is not a claim.

## 7. Integration acceptance

An adapter is done when: a recorded-fixture contract test passes, a real sandbox
call has been made and logged, the failure path has been exercised once, the
ledger row is written on success and failure, and the core clinical path still
works with the adapter disabled.
