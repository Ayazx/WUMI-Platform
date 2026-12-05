# G-85 — Who may DENY a permission, and what stops a lockout

**Status:** NEEDS DECISION · decision note only, no code · 2026-11-15
**Gap:** G-85 (S2) — found measuring the super-admin blast radius, not by review.
**Evidence:** `docs/security/SUPER-ADMIN-REACH.md` §5, `supabase/migrations/…0152`.

## 1. The question, decided

`api_admin_set_override` lets an administrator write a per-user, per-facility permission
override. Two shapes exist: a **grant** (this user may do X here) and a **deny** (this user
may not do X here). Deny wins in `authz.has_permission`.

The grant branch checks that you may only grant what you already hold. **The deny branch
checks nothing.** So a global administrator can deny `staff.manage` to a facility's only
administrator, and nobody inside that facility can undo it — the person who would need
`staff.manage` to clear the override is the person it was written against.

The question: is deny a normal administrative act with a subset rule, or is it break-glass
that only a super_admin may perform, and is it recorded as such?

## 2. What exists today

- `api_admin_set_override` — writes both shapes; grant is subset-checked, deny is not.
- `authz.has_permission` — deny beats grant beats role, at the facility, then globally.
- `authz.audit_log` — every override write is audited, so the *act* is traceable even
  though it is not *bounded*.
- No UI calls the deny branch. `api_admin_set_override` has no workstation surface, so the
  hazard is reachable only by an RPC caller with a session — a person, or a script using
  one.

## 3. Options

**A. Deny only what you hold.** Add the same subset check to the deny branch: you may deny
X only if you currently hold X. Cost: one condition. Effect: an administrator can no longer
remove a permission from someone more privileged than themselves — which is the lockout
path. But a *global* administrator holds `staff.manage` everywhere (7 of 18 permissions),
so they could still deny it. **This narrows the hazard without closing it.**

**B. Deny is super_admin break-glass.** The deny branch requires `current_role_at(null) =
'super_admin'`, and the row records why. Cost: deny becomes a rare, named act. Effect: a
facility administrator can grant but never deny, so no facility can be locked out by one of
its own people. A super_admin can still lock a facility — that is the break-glass trade, and
it is already the shape of every other super-admin reach.

**C. Deny requires a second administrator at the facility.** Two-person rule. Cost: a new
table or a confirmation token, and a real workflow. Effect: strongest, most expensive, and
nobody has asked for a two-person rule anywhere else in the product — introducing it in one
place would be inconsistent.

**D. Remove deny entirely.** Cost: none. Effect: you cannot suspend one permission without
changing someone's role, which loses the ability to say "this nurse may not dispense today
while the incident is open". Rejected as a capability loss, not a safety win.

## 4. Recommendation

**B, with A's check as well.** Deny becomes super_admin-only *and* subset-checked. That is
one condition plus one role test, it removes the self-lockout path completely, and it makes
the one remaining way to lock a facility a deliberate act by the only role that can already
reach every tenant.

What it costs, stated plainly: a facility administrator can no longer suspend a permission
without a super_admin. If that turns out to be needed in real operation, C is the answer,
not a silent widening of B.

## 5. The test that would prove it

Six pgTAP assertions in a new `override_deny_test.sql`:

1. a clinic_admin granting a permission they hold succeeds;
2. a clinic_admin granting one they do not hold is refused (`not_authorized`);
3. a clinic_admin **denying** anything is refused;
4. a super_admin denying `staff.manage` at a facility succeeds and is audited;
5. the denied administrator can still be restored by the super_admin;
6. the facility's own administrator cannot clear the override (no `staff.manage` while denied).

Until that file exists and passes, the deny branch is unguarded and this note is the only
thing standing between a mis-click and a locked-out clinic.

## 6. Sign-off

Not signed. This is a product-policy call (who may take a capability away), not a legal one,
so it needs a founder, not a lawyer. Until it is signed, **nothing changes in code** — the
hazard stays recorded rather than silently half-fixed.
