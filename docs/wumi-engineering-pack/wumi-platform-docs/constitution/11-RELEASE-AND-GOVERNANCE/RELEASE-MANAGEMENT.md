# Release Management, Change Control, Deprecation

Doc ID: WUMI-GOV-003 · v1.0 · One document, because these three are the same
process seen at different times.

## 1. Change classification

| Class | Examples | Approval | Evidence required |
|---|---|---|---|
| **C1 Breaking** | RPC rename/removal, table drop, permission change, money rule | founder | ADR + migration plan + deprecation window |
| **C2 Behavioural** | new workflow, new refusal, changed status flow | founder (async ok) | tests + exercised screen |
| **C3 Additive** | new table, new column nullable, new read RPC | engineering | migration + pgTAP + negative test if cross-tenant |
| **C4 Internal** | refactor, copy, styling | engineering | build + tests green |

A change that touches a clinical rule, a money rule, or a security boundary is
never C3 or C4, regardless of diff size.

## 2. Pre-merge checklist (applies to every class)

1. The rule has a test that fails without it.
2. The refusal path was exercised once and its message is human-readable.
3. Audit row exists for any clinical or financial change.
4. RLS + policies + audit coverage for any new table.
5. No new dependency, or a one-line justification.
6. `npm run build`, `flutter analyze`, `flutter test`, `supabase test db` green.
7. The screen (if any) was exercised against the local stack.
8. Docs updated when a decision changed — including this constitution.

## 3. Release

- **RM-01** A release is a tagged commit plus a written note: what changed, what
  was verified, what is known-broken.
- **RM-02** The note states the migration head (`…00132_rails_ledger.sql` today)
  so a rollback target is unambiguous.
- **RM-03** A release that changes a clinical workflow is exercised on staging
  with the same script used for acceptance.
- **RM-04** Rollback is a forward migration. There is no "undo the migration"
  button in production.

## 4. Deprecation policy

- **DP-01** An `api_*` function is deprecated by adding its replacement, not by
  changing it (API-14).
- **DP-02** The old function keeps working for at least one full client release
  cycle and logs one warning per actor per day.
- **DP-03** Removal requires an ADR naming every consumer that has migrated.
- **DP-04** A column is dropped only after it has been unused for a full cycle
  and a backup exists.
- **DP-05** A deprecated path is listed in the release note where it was
  introduced, not where it was removed.

## 5. Current state

No tags, no release notes, no staging, no CI. Commits are the only history.
That is acceptable for a two-person team building, and unacceptable from the
first paying facility. The first three artefacts to create: a `CHANGELOG.md`,
a release tag convention, and a staging environment.
