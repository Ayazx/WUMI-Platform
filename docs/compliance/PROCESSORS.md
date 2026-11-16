# Processors — who touches the data, and what is actually known about them

**Status:** written 2026-11-15 · P-12 · gap G-46
**Source of truth:** the `public.processors` table, read through `api_list_processors()`.

## Why this is a table and not a paragraph

A processors register rots the moment it is prose. A table can be queried, diffed, audited
(`authz.audit_log`, table `processors`), and — most importantly — has a column for "how sure are we",
which prose hides. `contract_status` and `verified_at` exist so that an unknown cannot be written as
if it were a fact.

## What is in it, as of this writing

| Processor | Role | Data | Where | Contract | Verified |
|---|---|---|---|---|---|
| Supabase (infrastructure) | infrastructure | All application data: Postgres, auth sessions, storage | Vendor region per project settings | `unknown` | never — no human check |
| Kong (local API gateway) | infrastructure | Requests in transit; no durable storage claimed | Local container | `unknown` | never — no human check |
| Mailpit (local dev mail) | telecom | Dev-only email capture | Local container | `none` | never — no human check |

Three rows is not a complete register. It is the set of processors this stack **proves** by running.

## The `contract_status` values, and what they mean

- `signed_dpa` — a signed data-processing agreement exists **and someone has read it**. Nothing is in
  this state. No DPA has been seen.
- `in_negotiation` — a conversation is open. Nothing is here.
- `none` — the processor is not in a position to have a contract (dev tooling, local containers).
- `unknown` — the processor may need a contract and nobody has established whether one exists. **This
  is the honest value for both production-relevant rows**, and it is the value a real deployment must
  change first.

## What is missing, named

1. **No signed DPAs.** Supabase (and any hosting, telecom, SMS, or AI provider added later) needs a
   contract before a patient's data touches it. `[PENDING LEGAL]`
2. **No production region decision.** `data_location` for Supabase reads "per project settings" because
   no project exists (G-05). A Pakistan-market deployment may need in-country processing; that is a
   legal determination, not an engineering one. `[PENDING LEGAL]`
3. **WhatsApp / Meta is absent** because it is not wired (G-15). When it is, it enters this table before
   it enters a code path.
4. **No AI provider row** because none is contracted (G-69…G-74).
5. **No review cadence.** `verified_at` records the last human check; nothing forces the next one. A
   monthly line in `docs/operations/ACCESS-REVIEW.md` is the nearest thing, and it does not cover this
   table yet.

## Rules for adding a row

- A row is added **before** the integration ships, not after.
- `contract_status` is set by whoever has the document in hand, never by inference from a vendor's
  marketing page.
- `verified_at` is NULL until a human checks the claims in that row and sets it deliberately. The
  migration originally seeded it with `now()`, which falsely claimed an inspection nobody performed;
  …0182 cleared it. A stale date is information;
  a missing date is not.
- No patient data in `data_processed`. Describe the category, never an example.

## How to read it

```sql
select * from public.api_list_processors();
```

Staff only (`staff.view`, or a super_admin). The table itself carries no grant to `authenticated` — the
RPC owns the check, and `processors_notice_test.sql` asserts both halves.
