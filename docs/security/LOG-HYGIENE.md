# Log hygiene — no PHI in a log line

**Status:** rule in force · gate: `scripts/check-phi-logs.mjs` (in `npm run lint`) ·
database half: `wumi-health/supabase/tests/tenant_rpc_gate_test.sql`'s sibling rule set.
**Gap:** G-31.

## The rule

A log line may contain an **identifier of a thing** — a refusal code, an RPC name, an
encounter id you already showed the user, a count, a duration, a table name.

A log line may **never** contain an **identifier of a person** or anything derived from one:

| Never logged | Examples that trip the gate |
|---|---|
| patient id | `patientId`, `patient_id`, `p_patient_id`, `v_patient_id` |
| CNIC / national identifier | `cnic`, `cnic_cipher`, `national_id`, `identifier_value` |
| a person's name | `firstName`, `lastName`, `full_name`, `display_name`, `patient_name` |
| date of birth | `dob`, `date_of_birth`, `birth_date` |
| phone | `phone`, `mobile`, `msisdn`, `contact_number` |
| any ciphertext | `note_cipher`, `cnic_cipher`, `ciphertext`, `*_cipher` |
| an RPC payload or result object | `payload`, `params`, `args`, `formData`, `body`, `data` |

That is the whole rule. The gate is a grep: it reads every `console.log` / `console.error`
/ `console.warn` / `console.info` / `console.debug` in `apps/hospital-web/src/**` and every
`raise notice` / `raise warning` / `raise info` in `wumi-health/supabase/migrations/*.sql`,
and fails with `file:line` when the statement's own text reaches for one of the values
above. It does not judge format, level or wording.

## Why

A log line is the one copy of a patient record that leaves the database with **no RLS
policy, no audit row and no retention rule**. Everything else in this system is built so
that reading a record is a decision somebody can be held to: `authz.has_permission` decides,
`authz.audit_log` records, `break_glass_grants` expires. A log line is none of those. It
goes to the platform log, where it stays for as long as the platform keeps logs, readable
by anyone with log access — a hosting engineer, a support rotation, a backup, a crash
report — and it is the one place a PHI exposure is found months later by somebody reading a
log, not by a test.

Two specifics worth naming:

- **`console.error("save failed", payload)` is the ordinary shape of the leak.** The payload
  of `api_save_encounter` contains the note and the assessment. Nobody writes that line
  intending to export a clinical note; they write it because the payload is what was at
  hand when the RPC refused.
- **`raise notice 'patient %', v_patient_id` is the same leak inside Postgres**, and it lands
  in the database log where nobody who owns the patient can see or delete it. The three
  `raise notice` statements that exist today are migration-time progress messages with no
  identifiers in them — the gate passes because of what they say, not because nothing scans
  them.

## How to log safely

Log the **code**, the **op**, and the **shape** — never the value.

```ts
// ✗ refused by the gate
console.error("save encounter failed", { patientId, payload });
console.error(`patient ${patientId} not found`);

// ✓ passes, and is more useful when you are on call
console.error("api_save_encounter refused", {
  code: error.code ?? "unknown",
  message: error.message, // a refusal code or a Postgres message, never a value
  op: "saveEncounter",
  encounterId,            // an id the user was already shown
});
```

```sql
-- ✗ refused by the gate
raise notice 'recomputing interpretation for patient %', v_patient_id;

-- ✓ passes
raise notice 'recompute_interpretation: report % changed, % rows', v_report_id, v_rows;
```

Three habits that keep the gate green without thinking about it:

1. **Log the refusal code, not the argument.** Refusal codes are API contract (API-03) and
   `src/lib/errors.ts` already turns each one into a sentence. The code tells you what
   happened; the argument tells you who it happened to.
2. **Log counts and ids of things, never ids of people.** `observations: 12` is useful.
   `patient 4f3a…` is a record in a log file.
3. **If you need the value to debug, you need it in a test, not in a log.** Write the test —
   that is the copy of the value that gets deleted with the branch.

## When the gate fires on something that looks fine

Do not add an exemption: there is none, by design (unlike the tenant gate, which needs one
because two dozen RPCs legitimately derive a tenant from a row). If a statement really does
carry no person-derived value, the fix is to say so in the code — rename the variable or log
the code instead — so the next reader can see it too.

## Where this is enforced

- `apps/hospital-web/scripts/check-phi-logs.mjs` — the grep. Runs in `npm run lint`, beside
  `check-tokens.mjs`. Fails with `file:line  <class> (<token>)  <statement>`.
- `WUMI_MIGRATIONS_DIR` — set it when the two repos are not checked out side by side;
  without it the SQL half is skipped with a warning line, because the workstation build
  must not fail on a missing sibling checkout.
- `wumi-health/supabase/tests/tenant_rpc_gate_test.sql` — the sibling rule for the same
  gap family (G-37): no `api_*` writes a tenant-scoped table without taking the
  organisation. Same discipline: derived from the catalog, fails loudly, planted negative
  check in the file.
