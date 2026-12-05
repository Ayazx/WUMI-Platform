# CI/CD

Doc ID: WUMI-GOV-002 · v2.0 · Status: **implemented and green in both
repositories** (verified 2026-11-08 against GitHub Actions run logs, not against
the workflow files).

## 1. What runs today

Two repositories, three workflow files, all on GitHub Actions (the repositories
are hosted on GitHub, so the platform choice was not open).

### `wumi-health` — mobile app + canonical schema

`.github/workflows/ci.yml`, triggers: `pull_request`, `push` to `main`.

| Job | Steps | Evidence 2026-11-08 |
| --- | --- | --- |
| `analyze · test` | `flutter pub get` → `flutter analyze` → `flutter test` | 999 tests, 1 skipped, `All tests passed!` (7m14s) |
| `migrations · pgTAP` | `supabase start` → `supabase db reset` → `supabase test db` | `Files=52, Tests=1218, Result: PASS` (2m25s; 53/1238 after the identity substrate, 2026-11-11) |
| `secret scan` | `gitleaks-action@v2`, full history (`fetch-depth: 0`) | pass (10s) |

### `wumi-platform` — workstation

`.github/workflows/ci.yml`, triggers: `pull_request`, `push` to `main`.

| Job | Steps | Evidence 2026-11-08 |
| --- | --- | --- |
| `lint · typecheck · build` | `npm ci` → `npm run lint` → `npm run build` | pass (1m9s) |
| `secret scan · dependency audit` | gitleaks (full history) → `npm audit --omit=dev --audit-level=critical` | `found 0 vulnerabilities` |

`.github/workflows/e2e.yml`, triggers: `workflow_dispatch`, nightly cron,
`pull_request` (ignoring `docs/**`). Starts a real local Supabase from the
**schema repo**, applies migrations + seed, runs `supabase test db`, builds the
app against that instance, runs all Playwright tests (7 smoke + 12 axe), and
uploads `test-results/` on failure. It is **not yet blocking** because it needs
`WUMI_SCHEMA_TOKEN` (a fine-grained PAT with read access to the schema repo) and
`WUMI_SCHEMA_REPO` — neither exists yet. The job fails loudly with
`::error::WUMI_SCHEMA_TOKEN is not configured` rather than silently skipping, so
a missing secret cannot masquerade as a green gate.

## 2. Why the split, and what is deliberately excluded

- **Flutter + schema are one repo, one workflow.** The schema is the contract the
  app's Dart tests mock against; splitting them would let the two drift in
  separate pipelines.
- **The workstation's e2e needs the schema repo.** Until `wumi-health` is public
  (or the token exists) the e2e job cannot be a blocking PR gate. Marking it
  blocking now would produce a permanently red required check that authors
  cannot fix — which trains people to ignore CI.
- **`npm audit` is critical-only, runtime-only.** Full `npm audit` on a Next.js
  tree fails on devDependency advisories with no fix path; that is noise, not a
  gate. Revisit if a high-severity runtime advisory lands without a fix.
- **No code coverage gate yet.** Coverage thresholds would be invented numbers
  until `ACCEPTANCE-THRESHOLDS.md` has a measured baseline. Reported, not gated.
- **No deployment job.** There is no staging environment; see §6.
- **No architecture/policy check beyond lint.** Enforceable ones (no hex literals
  outside `globals.css`, no `slate-`/`teal-` Tailwind literals) are a one-line
  grep and belong in CI once the design-token rule is stable. Tracked as G-75.

## 3. Rules

- **CI-01** A red pipeline blocks merge. No "merge and fix later".
- **CI-02** Quality numbers are enforced where a drop is unambiguous (analyze must
  be clean, pgTAP must pass). Totals are **not** hardcoded: adding tests must
  never require editing a workflow.
- **CI-03** Secret scanning runs on every push and on the full history.
- **CI-04** Dependency audit fails on a critical CVE in a runtime dependency.
- **CI-05** Builds are reproducible from a clean checkout: `npm ci`, never
  `npm install`. The lockfile is committed and authoritative.
- **CI-06** Migrations are tested on a database built from empty by
  `supabase db reset`, never on a developer's database.
- **CI-07** Failures are actionable: artifacts (Playwright traces) upload on
  failure; a missing prerequisite fails with an explicit `::error::` message.
- **CI-08** No secret ever reaches a log or an artifact. Workflows use
  `GITHUB_TOKEN` and repository secrets only; the build job's Supabase values are
  documented throwaways that point at `127.0.0.1`.

## 4. Branch protection (recommended, not yet applied)

Applying this needs repository admin rights, which this work did not assume.
Exact settings to enable on `main` in both repos:

- Require a pull request before merging (1 approval).
- Require status checks to pass: `lint · typecheck · build`,
  `secret scan · dependency audit` (platform); `analyze · test`,
  `migrations · pgTAP`, `secret scan` (health).
- Require branches to be up to date before merging.
- Block force pushes and deletions.
- Add `supabase + playwright` to required checks **only after**
  `WUMI_SCHEMA_TOKEN` exists.

## 5. Debugging a red pipeline

1. Read the failing step name; every step name states the intent, not the command.
2. Reproduce locally with the same commands and the same working directory —
   the platform jobs run in `apps/hospital-web`, the e2e job in the repo root
   with `schema/` checked out beside the app.
3. `flutter analyze` failures are fatal by design; fix the code, do not add
   `// ignore:` without a stated reason.
4. `supabase db reset` failures are almost always migration ordering or a
   migration that assumes seeded rows. Reset is the ground truth.
5. Playwright: download the `playwright-traces` artifact and open it with
   `npx playwright show-trace`.
6. Build failures on `supabaseEnv()` mean the env block was removed from the
   workflow — the guard is intentional (a build without config is not a build).

## 6. Deployment (not built)

No deployment pipeline exists. Production deployment is manual. Before the first
paying facility: staging → smoke → production, with the migration applied first
and verified, and a documented rollback that is a *forward* migration.
