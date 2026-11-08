# CI/CD

Doc ID: WUMI-GOV-002 · v1.0 · Status: **no CI exists in either repository**
(verified 2026-11-08: no `.github/workflows` in `wumi-health` or
`wumi-platform`). This is gap G-08.

## 1. Pipeline (to build, in this order)

```
wumi-health (mobile + schema)          wumi-platform (workstation)
  ├─ flutter analyze                     ├─ npm ci
  ├─ flutter test                        ├─ npm run lint
  ├─ npx supabase db reset               ├─ npm run build
  ├─ npx supabase test db  (1218)        ├─ npx playwright test
  ├─ secret scan                         ├─ secret scan
  └─ dependency audit                    └─ npm audit
```

Schema CI must run `db reset` from empty: a migration that only works on a
populated database is a migration that fails a new environment.

## 2. Rules

- **CI-01** A red pipeline blocks merge. No "merge and fix later".
- **CI-02** The test counts in `09-QUALITY-ASSURANCE/ACCEPTANCE-THRESHOLDS.md`
  are enforced, not reported: a decrease fails the build.
- **CI-03** Secret scanning runs on every push and on the full history monthly.
- **CI-04** Dependency audit fails on a critical CVE in a runtime dependency.
- **CI-05** Builds are reproducible from a clean checkout: no artifact committed
  that the build cannot regenerate.
- **CI-06** A migration is tested on a fresh database, not the developer's.
- **CI-07** The pipeline publishes the numbers it measured into the PR, so the
  reviewer does not have to trust a claim.

## 3. What must not be in CI

- Real PHI, real provider credentials, or production secrets.
- A test that needs a live third-party API (use recorded fixtures, IN-08).
- A flaky test marked "retry". A flaky test is a defect; retrying hides it.

## 4. Minimum viable first workflow

One file per repo, running the commands above on push and pull request, with a
30-minute timeout. That is enough to close G-08 and G-09 and to make every
subsequent claim in this constitution verifiable.

## 5. Deployment (not built)

No deployment pipeline exists. Production deployment is manual. Before the first
paying facility: staging → smoke → production, with the migration applied first
and verified, and a documented rollback that is a *forward* migration.
