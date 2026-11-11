# Usability Validation Protocol

Doc ID: WUMI-QA-007 · v1.0 · Status: **protocol only — no session has been run.**
Nothing in Wumi's documentation, decks or sales material may claim
receptionist-friendliness, clinician-friendliness or hospital-readiness until a
session below has been run and recorded. Design intention is not evidence.

## 1. Why this exists

Every "easy to use" claim so far rests on the author's opinion. That is the same
class of claim as "the tests pass" before anyone ran the tests. This protocol makes
the claim testable, cheap to run (one facilitator, one room, one afternoon per
role), and reproducible.

## 2. Ground rules

1. **Real work, not demos.** A participant performs the task; the facilitator
   never drives the mouse and never says "click here".
2. **The system is not explained first.** If a task needs training to start, that
   is a finding, recorded as such.
3. **Silence while working.** Think-aloud is allowed; coaching is not. Any prompt
   given is logged with a timestamp and counted as an intervention.
4. **Errors are the data.** A completed task with three wrong turns is a worse
   result than an abandoned task with a clear reason.
5. **Consent and privacy.** Synthetic patients only. No real PHI on screen, no
   recording without written consent.
6. **Language.** Run each role once in English and once in Urdu where the
   participant's working language is Urdu. Note RTL behaviour separately (G-24).

## 3. Participants (minimum viable)

| Role | n | Must have used |
|---|---|---|
| Receptionist / front desk | 2 | any clinic registration system, or paper |
| Doctor | 2 | any EMR, or paper notes |
| Nurse | 1 | any vitals/notes workflow |
| Lab technician | 1 | any LIS or paper register |
| Pharmacist | 1 | any dispensing system |
| Facility admin | 1 | any admin console |

If fewer than these are available, run what is available and report the reduced
sample explicitly. Do not generalise from n=1.

## 4. Task scripts

Each task has a start state, a goal stated in the participant's words, and a
success condition the facilitator can check without judgement.

### Reception
- **R1** Register a walk-in patient who has a CNIC. *Success:* patient exists, CNIC
  recorded, no duplicate created.
- **R2** Register a patient with no CNIC. *Success:* record created, marked
  unverified, no invented number.
- **R3** Register a patient whose CNIC already exists at another facility.
  *Success:* the system says so; the participant does not create a duplicate.
- **R4** Book today's slot for that patient. *Success:* appointment appears in the
  day list and in the queue.
- **R5** Mark a patient arrived and put them in the queue. *Success:* queue row
  moves, no double entry.

### Clinician
- **C1** Open the worklist and find the patient you are about to see. *Success:*
  correct patient opened.
- **C2** Record a consultation note and finalise the encounter. *Success:* note
  saved, encounter finalised, visible in history.
- **C3** Order a lab test. *Success:* order appears in the lab inbox.
- **C4** Prescribe a medication. *Success:* prescription appears in the pharmacy
  inbox.
- **C5** Find a patient's last three results. *Success:* within the timeline, no
  search detour.

### Nurse
- **N1** Record vitals for a queued patient. *Success:* values saved against the
  right encounter.

### Lab
- **L1** Claim an order from the inbox. *Success:* claimed by you, others cannot
  claim it.
- **L2** Enter a result, including one abnormal value. *Success:* flagged abnormal,
  not silently accepted.
- **L3** Sign and release the report. *Success:* released, appears in the patient
  timeline.

### Pharmacy
- **P1** Open a prescription and dispense it. *Success:* dispense recorded, stock
  effect visible.
- **P2** Handle a prescription the system blocks. *Success:* the participant can
  explain *why* it is blocked and what they must do — without the facilitator.

### Admin
- **A1** Add a staff member and give them the right role. *Success:* member can sign
  in and sees only their work.
- **A2** Find today's money: what was billed, what was collected. *Success:*
  numbers match the day's invoices.

## 5. Measurements

Per task, per participant:

| Metric | How |
|---|---|
| Completion | completed / completed-with-help / abandoned |
| Time on task | stopwatch from goal statement to success condition |
| Errors | wrong turns that required recovery (count) |
| Interventions | facilitator prompts (count, each with a note) |
| Screens touched | navigation count |
| Confidence | participant's 1–5 rating *after* the task |
| Comment | verbatim quote, at least one per task |

System-level, per session:

- **Blocking defects** — anything that stopped the task. These become S1 gaps.
- **Comprehension failures** — the participant could not say what the screen
  meant. A copy/design defect, not a training problem.
- **Accessibility observations** — keyboard-only run of the same task by the
  facilitator; note focus traps, unlabelled controls, contrast.

## 6. Pass criteria (proposed, pending founder approval)

These are proposals, not commitments, and they are deliberately modest:

| Role flow | Proposed |
|---|---|
| R1, R5 (the two highest-frequency desk tasks) | 90% completion, median ≤ 90s, 0 interventions |
| C1, C2 | 100% completion, median ≤ 3 min |
| L1, L3 | 100% completion, no mis-claim |
| P1 | 100% completion, 0 blocked-without-explanation |
| A2 | 100% correct numbers (a wrong number is a defect, not a usability issue) |

Anything below these is a finding with an owner and a gap id, not a training note.

## 7. What must not happen after a session

- Quoting a participant's praise as a validation result.
- Reporting completion without time, errors and interventions.
- Changing the task script after seeing a failure.
- Calling a session "a pilot" if no real patient data and no real workflow were
  involved.

## 8. Current status

| Item | State |
|---|---|
| Protocol | written (this document) |
| Participants recruited | none |
| Sessions run | none |
| Results recorded | none |
| Claims permitted | **none** beyond "designed for" |

The first session is the cheapest way to convert several opinions into evidence.
It is blocked only on recruiting one receptionist and one doctor — not on code.
