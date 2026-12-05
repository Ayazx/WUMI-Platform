# HIVE Deploy Checklist — 10-infra

**Doc ID:** WUMI-OPS-HIVE-DEPLOY-001 · **Status:** written 2026-11-17 · **Owner:** 10-infra (Infrastructure and DevOps)
**Scope:** workstation repo `wumi-platform` + its sibling schema repo `wumi-health`. Marketing site `wumi-health-launchpad` is **frozen** (constitution) and is not touched by this checklist.

## 0. Status statement

**No production action has been taken by this agent or by any HIVE team.** Everything below
describes the current measured state and the gates that must clear before one. No deployment,
no destructive database operation, no credential rotation, no branch or worktree deletion has
been performed. The hosted Supabase project and the Vercel deployment recorded in
`docs/operations/DEPLOY.md` §"Executed 2026-11-17" are a **demo environment on fake data**
and are not a production system; they must not be described as production-ready.

## 1. What is local only

Nothing in this list is reachable by a real clinic. Each item runs only on a developer machine
or in a CI runner that starts its own database.

| Item | Where it runs | Evidence |
|---|---|---|
| Workstation app (`apps/hospital-web`) | `127.0.0.1:3100` against a local Supabase | `docs/operations/DEPLOY.md` |
| Supabase database (schema + seed) | local `supabase start` / `supabase db reset` | `docs/operations/HOW-TO-SEE.md` |
| pgTAP suite (186 migrations, 90 files, 1602 assertions) | `supabase test db` on a freshly reset DB | `docs/REMAINING.md` |
| Playwright e2e (23 tests) | nightly / `workflow_dispatch` only; blocked on `WUMI_SCHEMA_TOKEN` + `WUMI_SCHEMA_REPO` | `docs/constitution/11-RELEASE-AND-GOVERNANCE/CI-CD.md` §1 |
| PHI-in-logs gate (`check-phi-logs.mjs`) | `npm run lint` (scans 231 files); fails closed if the SQL tree is absent | `REMAINING.md` (G-31) |
| Design-token gate (`check-tokens.mjs`) | `npm run lint` | `ARCHITECTURAL-GAPS.md` G-75 |
| Restore rehearsal (`scripts/rehearse_restore.sh`) | local dump/restore; hosted PITR unmeasured | G-05 |
| Branch protection | not applied — needs repo admin | CI-CD §4 |
| Any production deployment pipeline | none exists | CI-CD §6 |

## 2. Missing secret — `WUMI_SCHEMA_REPO_TOKEN`

- **Name:** `WUMI_SCHEMA_REPO_TOKEN` (fine-grained PAT, read access to the sibling schema repo).
- **Also required:** `WUMI_SCHEMA_REPO` (repo slug).
- **Consumer:** `.github/workflows/e2e.yml` in `wumi-platform` — checks out the schema repo, starts
  Supabase from it, applies migrations + seed, runs pgTAP, builds the app, runs Playwright.
- **Current behaviour without it:** the job fails loudly with `::error::WUMI_SCHEMA_TOKEN is not
  configured` (CI-07). It does **not** silently skip. This is deliberate: a missing secret must
  not masquerade as a green gate (G-31 / G-76).
- **Consequence:** e2e is not a required check; 23 tests run nightly/manual only.
- **Value handling:** this document never prints, stores, or transmits a secret value. The secret
  is created by a human in the Vercel/GitHub secret store; its existence is confirmed out of band.
  No workaround (skip, mock, or cached schema) is authorized.

## 3. What is already live (demo only, not production)

Recorded in `docs/operations/DEPLOY.md` §"Executed 2026-11-17". Listed here so a reviewer can tell
live state from local state.

| Thing | State | Classification |
|---|---|---|
| `wumihealth.com` (marketing site) | live on Vercel, team `mcorpltc` | production marketing site; **frozen** — no edits without explicit human approval |
| Workstation `mcorpltc/wumi-workstation` | deployed, Production, Ready, URL `https://wumi-workstation-ig9er146o-mcorpltc.vercel.app` | **demo** — seeded fake data, known passwords in private repo |
| Supabase project `gqztkqgqqcboykoimwqv` | restored to `ACTIVE_HEALTHY`; 167 migrations applied; seed loaded | **demo** — not for real patient data |
| Hosted sign-in | verified end to end (password → MFA → TOTP → `api_get_facility_state`) | demo path only |
| Deployment Protection (Vercel Authentication) | **still enabled** — one manual step remains to turn it off | pending human decision |

## 4. Human approvals required before any production action

No production action may be taken until every row below is satisfied and recorded. Owners are
named individuals/roles; "founder" = Muhammed Musa (CEO) unless noted.

| # | Approval / action | Needed from | Why it blocks production |
|---|---|---|---|
| A1 | Create `WUMI_SCHEMA_REPO_TOKEN` (and set `WUMI_SCHEMA_REPO`) in the repo secret store | founder (repo admin) | unblocks e2e as a required check (G-76) |
| A2 | Confirm the secret exists (out of band) so CI can be re-run | 10-infra | re-run e2e and promote to required check |
| A3 | Turn off Deployment Protection → Vercel Authentication for `wumi-workstation`, **or** keep it and accept that every invited clinic needs a Vercel account | founder | decision was invite-only login; extra gate contradicts it |
| A4 | Rotate the Supabase access token that was pasted into chat | founder | token was exposed; regenerate at `supabase.com/dashboard/account/tokens` |
| A5 | Apply branch protection on `main` in both repos (PR + 1 approval, required checks, no force push/delete; add e2e only after A1) | repo admin (founder) | CI-04/§4; needs admin rights this session does not have |
| A6 | Choose a hosted Supabase region for real patient data (legal question) | founder + legal | `docs/compliance/PROCESSORS.md`; demo region is not a decision |
| A7 | Decide MFA policy for a public demo (options A–D in `DEPLOY.md`) | founder explicit sign-off | product rule "2FA must not be bypassed" |
| A8 | Named clinical safety officer for contraindication policy (G-68/G-82) | founder | blocks any clinical claim |
| A9 | Accountant restatement of the Sep-2025 audit ($0 equity vs 51/49) before any data room | founder | data-room gate (project memory) |
| A10 | Any production deployment, destructive DB operation, credential rotation, or branch/worktree deletion | founder explicit approval | constitution: never without human approval |

## 5. Secret handling rules (non-negotiable)

- Never print, log, commit, or store a secret value in a document, chat, PR, or artifact.
- Confirm existence only, out of band. Record "exists / missing", never the value.
- CI uses `GITHUB_TOKEN` and repository secrets only; build-job Supabase values are documented
  throwaways pointing at `127.0.0.1` (CI-08).
- No workaround is authorized when a secret is missing: the gate fails loudly (CI-07).

## 6. Verification commands (run after A1/A2)

```bash
# platform repo
npm ci && npm run lint && npm run build
# e2e (requires WUMI_SCHEMA_REPO_TOKEN + WUMI_SCHEMA_REPO)
# triggered via workflow_dispatch or PR; must pass before promotion to required check
```

No production action is authorized as a result of these commands passing. Passing CI is a
prerequisite, not an approval.

## 7. Related documents

- `docs/operations/DEPLOY.md` — deployment record and remaining manual step
- `docs/operations/HOW-TO-SEE.md` — how to see each backend capability
- `docs/operations/RUNBOOK.md` — incident procedures (local stack)
- `docs/REMAINING.md` — walls and frontend/operational polish
- `docs/constitution/11-RELEASE-AND-GOVERNANCE/CI-CD.md` — CI rules and branch protection
- `docs/constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` §14 — program run status (G-31, G-76)

## 8. Change log

- 2026-11-17 — initial version (10-infra). No production action taken.
