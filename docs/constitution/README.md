# Wumi Engineering Constitution

Status: v0.1 · in force for new work · gaps tracked in `13-ROADMAP/ARCHITECTURAL-GAPS.md`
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
2. Find your domain's document under `03-` to `10-`.
3. Any decision that changes an interface, a data model, a security boundary, or
   a user-visible behaviour gets an ADR (`11-RELEASE-AND-GOVERNANCE/ARCHITECTURE-DECISIONS.md`).
4. If reality contradicts a document, the document is wrong until proven
   otherwise — file the gap in `13-ROADMAP/ARCHITECTURAL-GAPS.md` in the same PR.

## Evidence rule

Every factual claim about the current system carries a source: a migration
filename, a file path, a test file, or a measured command output. Claims without
evidence are marked `[UNVERIFIED]`. Numbers in pitch decks are marketing and are
never used as engineering evidence.
