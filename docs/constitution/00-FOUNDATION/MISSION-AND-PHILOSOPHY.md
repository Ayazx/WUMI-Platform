# Mission and Product Philosophy

Doc ID: WUMI-FND-001 · v1.0 · Owner: Founder & CEO

## What Wumi is

A clinic operating system plus a patient-held, consent-governed, CNIC-anchored
record, plus the lab and pharmacy rails that make the record useful. One system
of record, many surfaces.

## Who it must serve

Receptionists, clinicians, nurses, lab technologists, pharmacists, clinic and
hospital administrators, patients, and eventually researchers and payers. None of
them should need technical training to do their job inside Wumi.

## The asymmetry we accept

Internal complexity, external simplicity. Encryption, consent gates, RLS, audit
ledgers, and interaction checks are our problem. A receptionist sees a name, a
time, and a button.

## Product principles (ranked; higher beats lower in a conflict)

1. **Never lose or corrupt a clinical fact.** A slow screen is annoying; a wrong
   medication record is harm.
2. **The record belongs to the patient.** Access is granted, scoped, revocable,
   and audited — never implied.
3. **Every action has a receipt.** If it changed a clinical or financial fact,
   an audit row exists.
4. **The next screen is obvious.** If a user has to be taught a workflow twice,
   the workflow is wrong.
5. **Offline is normal, not exceptional.** Connectivity is a variable, not a
   precondition.
6. **AI drafts; humans sign.** No AI output becomes a clinical record without an
   identified clinician's approval.

## What we do not do

- We do not claim certifications, integrations, or regulatory status we have not
  earned with evidence.
- We do not ship a number into a deck that a query cannot reproduce.
- We do not add a provider, a database, or a framework because it is fashionable.
