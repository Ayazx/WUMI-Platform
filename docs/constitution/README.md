# Wumi Engineering Constitution

Status: v0.4 · in force for new work · **not institutionally complete** ·
gaps tracked in `13-ROADMAP/ARCHITECTURAL-GAPS.md`
Owner: Founder & CEO (Muhammed Musa) · Engineering executes
Scope: every Wumi surface — Flutter app (`WUMI-V1.01`), workstation
(`WUMI-Platform`), website (`wumi-health-launchpad`), and the database that all
three share.

## Why this exists

Wumi is one clinical system of record with several faces. A rule that lives only
in a slide deck, a chat, or one engineer's head becomes a defect the moment a
second surface is built. This constitution makes the rules explicit, testable,
and versioned.

## How to use it

1. Read `00-FOUNDATION/ENGINEERING-CONSTITUTION.md` before writing code.
2. Find your domain's document below.
3. Any decision that changes an interface, a data model, a security boundary, or
   a user-visible behaviour gets an ADR (`11-RELEASE-AND-GOVERNANCE/ARCHITECTURE-DECISIONS.md`).
4. If reality contradicts a document, the document is wrong until proven
   otherwise — file the gap in `13-ROADMAP/ARCHITECTURAL-GAPS.md` in the same PR.

## Evidence rule

Every factual claim about the current system carries a source: a migration
filename, a file path, a test file, or a measured command output. Claims without
evidence are marked `[UNVERIFIED]` or `[PENDING]`. Numbers in pitch decks are
marketing and are never used as engineering evidence.

## Map

| Path | Contents |
|---|---|
| `00-FOUNDATION/` | engineering rules R-01…R-20, mission and ranked principles, governance and decision rights |
| `01-CURRENT-STATE/` | measured inventory, exact table list, capability matrix per surface |
| `02-ARCHITECTURE/` | system shape, boundaries, why three surfaces, offline-first rules (what may and may never be queued) |
| `03-ENGINEERING/` | software standards (TS/Dart/SQL), web frontend standards, database standards, API contract standards |
| `04-DESIGN/` | design constitution — inherits `wumi-health/docs/DESIGN-SYSTEM.md`, records the workstation gap |
| `05-HEALTHCARE/` | domain model, FHIR R4 status, terminology, data integrity, clinical safety hazard log, patient identity, NADRA (blocked) |
| `06-ARTIFICIAL-INTELLIGENCE/` | AI constitution: gateway responsibilities, draft-until-signed |
| `07-INTEGRATIONS/` | adapter rule, WhatsApp Cloud API (verified payload + BSUID), appointment orchestration, webhook standards, external healthcare systems, payments, lab, insurance |
| `08-SECURITY-AND-PRIVACY/` | top-level policy + threat model, access control, encryption, tenant isolation, privacy, data governance, incident response |
| `09-QUALITY-ASSURANCE/` | the five-part gate, measured and proposed thresholds, clinical blockers |
| `10-OPERATIONS/` | observability, disaster recovery + backup verification, production launch gate and kill-switch design |
| `11-RELEASE-AND-GOVERNANCE/` | ADR-0001…0008, CI/CD pipeline, release management + change control + deprecation |
| `12-TEST-REGISTRY/` | test layers, rule coverage by file, browser coverage, the healthcare test set we owe |
| `13-ROADMAP/` | gap register (S1/S2/S3) and phased implementation roadmap |

## Deliberately not created yet

Empty documents are worse than absent ones. These directories exist only when
there is something true to put in them:

- `05-HEALTHCARE/FHIR-R4-STANDARDS.md` — waiting on the export interface (G-14).
- `05-HEALTHCARE/NADRA-NISHAN-INTEGRATION.md` — waiting on official docs and
  sandbox (G-07).
- `06-ARTIFICIAL-INTELLIGENCE/AI-SCRIBE.md`, `RESEARCH-ENGINE.md`,
  `EVALUATION-FRAMEWORK.md` — no numbers exist, and a specification without
  thresholds would imply a safety claim.
- `07-INTEGRATIONS/WHATSAPP-META-API.md` — the rules are in
  `INTEGRATION-STANDARDS.md` §2; a full document lands with the adapter.
- `08-SECURITY-AND-PRIVACY/THREAT-MODEL.md` — the paragraph-level model is in
  `SECURITY-CONSTITUTION.md`; a STRIDE pass per subsystem lands with each
  subsystem.

## Domain status (2026-11-08)

| Domain | Specified | Implemented | Verified | Blocking dependency |
|---|---|---|---|---|
| Foundation / engineering | ✅ | ✅ | ✅ | — |
| Current state | ✅ | — | ✅ measured | — |
| Architecture | ✅ | ✅ | ✅ | — |
| Database / API | ✅ | ✅ | ✅ 1218 pgTAP | — |
| Design | ✅ | ✅ tokens + 3 primitives | ✅ 12 routes axe | `Table`/`Field` primitives |
| Healthcare domain | ✅ | partial | partial | G-10, G-03 |
| FHIR R4 | ✅ | ❌ | ❌ | validator in CI |
| Terminology | ✅ | partial | partial | licence confirmation |
| Clinical safety | ✅ | partial | partial | named clinical owner |
| NADRA | blocked | ❌ | ❌ | official docs + contract |
| AI | ✅ | ❌ | ❌ | PHI-permitted provider, dataset |
| Integrations | ✅ | ❌ | ❌ | Meta verification, partner specs |
| Security / privacy | ✅ | partial | ✅ 8 negatives | legal determinations |
| Quality | ✅ | ✅ CI in both repos | ✅ 999 flutter + 1218 pgTAP + 19 e2e | coverage gate, monitoring |
| Operations | ✅ | ❌ | ❌ | backup rehearsal, monitoring |

"Specified" means a document exists with acceptance criteria. It never implies
the criteria pass.

## The one-line version

The database owns the rules, every surface renders them, every change is audited,
and nothing is claimed that a command cannot prove.

## Version history

| Version | Date | Change |
|---|---|---|
| v0.1 | 2026-11-07 | Foundation, architecture, database, design rules; first gap register |
| v0.2 | 2026-11-07 | Security/privacy set, quality set, healthcare domain, AI governance, integrations, operations |
| v0.3 | 2026-11-08 | Status table splitting specified / implemented / verified; design tokens across all 12 routes; axe gate |
| v0.4 | 2026-11-08 | CI implemented and green in both repos (G-08/G-09 closed, ADR-0009); doc-vs-repo number corrections |
