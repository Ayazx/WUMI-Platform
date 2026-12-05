# Governance

Doc ID: WUMI-FND-002 · v1.0

## Decision rights

| Decision | Decides | Consulted | Record |
|---|---|---|---|
| Clinical data model, consent semantics | Founder & CEO | Clinician advisor | ADR |
| Schema migration to production | Founder & CEO | — | PR + ADR if breaking |
| New external provider (NADRA, Meta, payment, lab) | Founder & CEO | — | ADR + integration doc |
| Design system change | Design owner | Engineering | ADR |
| Adding a runtime/framework/database | Founder & CEO | Engineering | ADR |
| Local dev convention | Engineering | — | `docs/memory/PROJECT_MEMORY.md` |

## Document lifecycle

1. **Draft** — exists, not enforced.
2. **In force** — enforced in review; the header says so.
3. **Superseded** — kept for history, linked from the replacement.

Every document carries: ID, version, status, owner, last reviewed date. A
document that has not been reviewed in 180 days is treated as draft until
re-confirmed.

## The three files that must stay true

- `docs/memory/PROJECT_MEMORY.md` — durable facts and gotchas.
- `docs/memory/MASTER_PROMPT.md` — current state, next slices, definition of done.
- This constitution — the rules those two operate under.

When they disagree, the constitution wins for rules, the memory files win for
environment facts, and reality wins over both — file a gap.

## Review cadence

- Per PR: does this change a rule, an interface, or a measured number?
- Monthly: re-read the current-state inventory; correct drift.
- Per release: verify the acceptance registry still matches shipped behaviour.

## Approval of exceptions

An exception to a MUST rule is allowed only as an ADR with: the rule, why it
cannot hold, the compensating control, and the date it expires. Exceptions
without an expiry are not exceptions; they are the new rule — write it down.
