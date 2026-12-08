# Deploying the workstation — what is required, and what is missing

**Status:** written 2026-11-16 · **nothing here has been executed against a hosted environment.**
It is a checklist, not a report.

## The measured situation

| Thing | State |
|---|---|
| `wumihealth.com` (marketing site) | **live** — Vercel project `wumi-health-launchpad`, team `mcorpltc` |
| The workstation app | builds clean, runs on `127.0.0.1:3100` against a **local** Supabase |
| The Supabase project the site points at (`gqztkqgqqcboykoimwqv`) | **does not resolve** — DNS fails, every REST path returns nothing. Gone or paused |
| `supabase` CLI auth | **not logged in** (`AccessTokenRequiredError`) |
| Vercel CLI auth | logged in as `ayaz-4709` (team `mcorpltc`) |

The site is up. The app is not deployable yet: there is no database for it to talk to, and
creating one needs an account this session does not have.

## What the workstation needs to run anywhere

Two environment variables, nothing else:

```
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
```

## The checklist

1. **Create the database** — a Supabase project. Region is a `[PENDING LEGAL]` question for real
   patient data (`docs/compliance/PROCESSORS.md`); for a public demo of fake data it is not.
2. **Push the schema** — `npx supabase link --project-ref <ref>`, then `npx supabase db push`
   (167 migrations, verified to apply from scratch on a clean local reset).
3. **Seed demo data** — `supabase/seed.sql` creates one clinic, one lab, one pharmacy, four
   patients, staff accounts and appointments. **This is fake data and must be labelled as such on
   every screen a stranger can reach.**
4. **Deploy** — `vercel --cwd apps/hospital-web` with the two variables set for Production and
   Preview. Next.js is auto-detected. `apps/hospital-web/vercel.json` pins the server functions to
   `bom1` (Mumbai), next to the database (Supabase `ap-south-1`): every page makes 5 to 7 database calls in a row, and from
   the default `iad1` (Washington) each one costs about 230 ms. If the Supabase project ever moves
   region (Project Settings → General), change `regions` to the matching Vercel region.
5. **Link it from `wumihealth.com`** — one CTA on the marketing site pointing at the deployment.
   Do this only once step 4 has a URL: a link to nothing is worse than no link.

## The decision that blocks step 4

Staff sign-in is password + TOTP, and the middleware enforces `aal2`. A stranger cannot scan a QR
code from a web page, so a public demo has to choose:

- **A. A demo account with MFA disabled** — a second, labelled tenant. Weakens the product's own
  rule ("2FA must not be bypassed") and needs a founder's explicit sign-off.
- **B. Publish the demo account's TOTP secret on the demo page** — the account is public anyway,
  so the secret is not a secret; the second factor becomes ceremony. Same sign-off needed.
- **C. No login: a read-only tour** — screenshots and recorded flows on the marketing site. Nothing
  to exploit, nothing interactive, and it tests nothing.
- **D. Keep the demo private** — an invite-only login with real TOTP, given to named clinics.

## What must not be claimed until it is true

Deploying a seeded demo does **not** make the system production-ready. The honest line stays what it
is today: one market, one currency, one language, one facility archetype, working end to end on
seeded data; zero real clinics, zero paying customers, zero usability or screen-reader sessions.

## Executed 2026-11-17 — what is actually live

This section is a record, not a plan.

| Step | Result |
|---|---|
| Supabase project `gqztkqgqqcboykoimwqv` | was **INACTIVE**, restored via the Management API — now `ACTIVE_HEALTHY` |
| Schema | all **167** local migrations applied in order through the Management SQL API and recorded in `supabase_migrations.schema_migrations`; no name collisions with the launchpad's four tables (waitlist, demo_requests, profiles, user_roles) |
| Seed | `supabase/seed.sql` applied — 4 patients, 5 facilities, 5 encounters, 14 staff/patient users, 18 permissions |
| Workstation | deployed as `mcorpltc/wumi-workstation` → `https://wumi-workstation-ig9er146o-mcorpltc.vercel.app` (Production, Ready) |
| `wumihealth.com` | "Clinic sign-in" CTA live in desktop nav and mobile menu, pointing at the workstation |
| Hosted sign-in | verified with the real client path: password → MFA factor → TOTP challenge → verify → `api_get_facility_state` returned `{frozen: false, …}` |

**One manual step remains.** The Vercel project has Vercel Authentication (Deployment
Protection) enabled, so the first request redirects to a Vercel/Google sign-in before the app's own
login appears. With the invite-only decision, the clinic's password + TOTP should be the only gate.
Turn off **Deployment Protection → Vercel Authentication** for `wumi-workstation` in the Vercel
dashboard. After that, an invited clinic needs only the account and its TOTP. If the team prefers
the extra gate, keep it — but then every invited clinic also needs a Vercel account, which was not
the decision taken.

> **[ROTATION REQUIRED]** Rotate the Supabase access token (`supabase.com/dashboard/account/tokens`), the Instatic CMS write PAT (`imcp_pat_*`, also present in frozen `wumi-health-launchpad/docs/SESSION_STATE.md` and `wumi-health-launchpad/docs/imcp_helper.py` pending manual unfreeze), and the `Users GW` account password (`vault/00_inbox/Users GW/Add new users.extract.md`). Store rotated tokens in local environment variables only — never in repo files or memory docs.

**Rotate the Supabase access token.** It was pasted into a chat to unblock this work. It was used
only as an environment variable and never written to a file or committed, but it should be
regenerated at `supabase.com/dashboard/account/tokens`.

**This is a demo environment**, not a production system: the seeded accounts have known passwords
and their TOTP secrets are in `supabase/seed.sql` (the private repo). Do not put real patient data
in this project. The honest capability line is unchanged — one market, one currency, one language,
one facility archetype on seeded data; zero real clinics, zero paying customers, zero usability or
screen-reader sessions.
