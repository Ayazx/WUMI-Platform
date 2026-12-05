# G-44 — Deletion and anonymisation: what "erase this patient" actually does

**Status:** NEEDS DECISION · decision note only, no code · 2026-11-15
**Gap:** G-44 (High) — "No deletion/anonymisation workflow. Next step: request → review →
audited job."
**Master prompt:** §3 decision-blocked · P-14.

## 1. The question, decided

When a patient (or a facility, or a court) asks for their record to be erased, which of
these is the answer: **(i)** the patient row is deleted and everything cascades, **(ii)** the
patient row and its identifiers are anonymised in place while clinical rows stay, **(iii)**
identifiers are replaced by a pseudonym so linkage survives internally, or **(iv)** the
request is recorded and refused until legal answers. Choose one, per request class
(patient request / facility request / court order), and say what the requester is told.

## 2. What exists today

| Fact | Where |
|---|---|
| `patients` has **no DELETE policy** and the table grants only `SELECT, UPDATE` — no client can delete a patient row, and no erasure RPC exists | `20260618000020_patients.sql` |
| **61 `ON DELETE CASCADE` clauses** exist across the schema; **23** of them are on a `patient_id` pointing at `public.patients(id)` — one `DELETE FROM patients` destroys the chart in a single statement | measured by grep over all 150 migrations |
| Two FKs to `patients` are `ON DELETE RESTRICT`, so that same delete **fails** for anyone ever verified or invoiced: `identity_verifications.patient_id` and `invoices.patient_id` | `…0133:95`, `…0131:49` |
| `authz.audit_log` stores `to_jsonb(OLD)` on every DELETE, is append-only by trigger, and is unreadable by every app role — so a deleted patient's `given_name`, `family_name`, `birth_date`, `app_id`, `card_token` and identifier ciphertexts survive any deletion, permanently | `…0018` |
| `attachments` rows cascade, but the bytes live in the private `reports` bucket at `<patient_id>/…` and there is no SQL delete path for storage objects | `…0053` |
| `patients.app_id` and `patients.card_token` are `UNIQUE NOT NULL` — they cannot be nulled, only overwritten with a tombstone | `…0020` |
| `pdpb_consents` is keyed on `auth.users(id) ON DELETE CASCADE` — deleting the account erases the consent history, which is an accountability record | `…0005` |
| ADR-0012 already ruled on the adjacent question: a merge records a relationship and **never deletes a row** | `ARCHITECTURE-DECISIONS.md` |

Consequence worth stating plainly: **there is no operation today that erases a patient.**
A hard delete is blocked by constraints on any real record, would leave the audit log and
the PDFs behind if it were not, and would destroy the chart irreversibly if it were.

## 3. Options

| | What it is | Cost | What it breaks | What it makes impossible |
|---|---|---|---|---|
| **A** | Hard delete (cascade) | One statement, 0 days | Fails on any verified or invoiced patient; destroys the chart; leaves `audit_log` + storage bytes; irrecoverable | Answering "did this person exist, and what did we do to them" — permanently |
| **B** | Anonymise in place: overwrite `patients` direct identifiers with tombstones, delete `patient_identifiers` rows, leave clinical rows untouched — one audited RPC, permission-gated, dry-run first, hold-check first | 1 migration + 1 RPC + tests · ~3–4 days · no query cost (one patient's rows) · storage unchanged | Old receipts, lab headers and encounter lists render a tombstone instead of a name; CNIC lookup stops resolving that person, so a mistaken erasure plus a re-registration produces a **second, unlinked chart** — a clinical hazard; one-way | Un-anonymising (no key is kept). The decision is irreversible by design, which is why it must be reviewed first |
| **C** | Pseudonymise: keep the row and demographics, replace identifiers with a per-patient pseudonym token | ~same as B, plus a **separate** Vault secret (the CNIC pepper `cnic_hmac_pepper_v1` must not be reused) | Satisfies internal linkage, not an erasure request that names the person | Honest erasure: the name is still there |
| **D** | Record the request, refuse erasure until legal answers | 1 table + 1 RPC · ~1–2 days | Any contract or law promising erasure — `[PENDING LEGAL]` | Nothing; it is reversible |

## 4. Recommendation

**D immediately, then B when — and only when — legal has answered two questions:** does
erasure reach *clinical* records at all, and what must happen to `invoices` and
`identity_verifications`, which are the two records the schema already refuses to lose.

Reason: the same reasoning as G-42 — make the operation observable and reviewed before it is
destructive. A `deletion_requests` table plus `api_deletion_dry_run()` (what would be
tombstoned, what would be refused, which hold blocks it) costs two days and answers the
reviewer's actual question. B then becomes the execution half, not a new design. Shipping B
first would mean the first request decides the policy by accident.

What would change the recommendation:

- Legal answering that erasure applies only to identifiers, never to clinical records → **B**
  as written, and the tombstone vocabulary is the whole feature.
- Legal answering that a court order requires the clinical rows gone → A becomes necessary,
  and the note must then also decide what happens to `audit_log` (which no app role can
  clean) and to the `reports` bucket (which no SQL can reach). That is a second note.
- A facility contract promising erasure within N days → the request record becomes the SLA
  artefact and must carry timestamps a clinic can be measured against.

## 5. The test that would prove it

`wumi-health/supabase/tests/patient_anonymisation_test.sql` — pgTAP, `plan(8)`:

1. After `api_anonymise_patient(<id>, <reason>)`: `patients.given_name IS NULL`,
   `app_id <> <original>`, `card_token <> <original>`, and the row **still exists**.
2. `is((select count(*) from patient_identifiers where patient_id = <id>), 0)` while
   `is((select count(*) from observations where patient_id = <id>), <before>)` and the same
   for `encounters` — the chart survives, the identity does not.
3. `is((select count(*) from invoices where patient_id = <id>), <before>)` — the RPC never
   attempts to remove a `RESTRICT`-referenced row.
4. A second call raises `already_anonymised`.
5. `authz.audit_log` holds an `UPDATE` row on `patients` for that id with `actor_uid` = the
   caller and `new_data->>'app_id'` = the tombstone.
6. `api_get_patient_record(<id>)` still returns the chart — nothing 500s downstream.
7. A dry run returns the field list and changes nothing (`is` on a field value before/after).
8. **The honest limit, measured rather than assumed:** the original `given_name` is still
   present in `authz.audit_log.old_data` for that patient. The assertion records it, so the
   note's claim that "deletion does not delete" stays a fact rather than a footnote.

The legal-hold refusal (`patient_on_legal_hold`) is owned by `legal_hold_test.sql` (G-50) and
referenced here so the pair cannot drift.

## 6. Sign-off

| Who | For what |
|---|---|
| **Legal counsel / Data Protection Lead** | Whether erasure reaches clinical records; what happens to invoices and verification events — `[PENDING LEGAL]` |
| **Founder & CEO** | Countersigns the irreversibility; owns what a clinic is told |
| **Clinical governance (a named clinician)** | The "second, unlinked chart" hazard in option B — the one consequence that is clinical, not legal |

`[UNVERIFIED]`: whether any instrument in force gives a patient a right to erasure of clinical
records, and what its exceptions are. `[PENDING LEGAL]`: the retention obligations that
override an erasure request (which is exactly the class G-42 must name first — the two notes
must be signed together, or B can delete what G-42 requires be kept).

**The line to sign:** *"Ship the erasure-request record and its dry run now; do not ship the
anonymise RPC until I have answered whether erasure reaches clinical records and what happens
to invoices and identity verifications — yes / no."*
