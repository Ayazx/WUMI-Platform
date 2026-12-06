import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  NEXT_STEPS,
  WELCOME_SLUGS,
  isNoIdReason,
  isWelcomeSlug,
  normalizeIdentifier,
  onboardingCard,
  welcomePath,
} from "../src/lib/patient-onboarding.mjs";

const page = readFileSync(new URL("../src/app/(patient)/patient/welcome/[step]/page.tsx", import.meta.url), "utf8");

test("the frozen next_step enum is complete (WAVE13-CONTRACTS.md §3.1)", () => {
  assert.deepEqual([...NEXT_STEPS].sort(), [
    "answer_entry_question", "choose_path", "claim_in_person_pending", "claim_with_code", "claim_with_otp",
    "confirm_match", "deferred_waiting_for_visit", "done", "find_record", "intake", "minimum_identity",
  ]);
});

test("every next_step maps to a welcome screen the page renders, and done leaves the flow", () => {
  for (const step of NEXT_STEPS) {
    const path = welcomePath(step);
    if (step === "done") {
      assert.equal(path, "/patient");
      continue;
    }
    const slug = path.replace("/patient/welcome/", "");
    assert.ok(isWelcomeSlug(slug), `${step} -> ${slug} is a known slug`);
    assert.ok(page.includes(`step === "${slug}"`), `the page renders a section for ${slug}`);
  }
  assert.ok(page.includes('step === "lost"'), "the lost-code screen is rendered");
  assert.equal(new Set(WELCOME_SLUGS).size, WELCOME_SLUGS.length, "slugs are unique");
});

test("unknown or missing steps fall back safely", () => {
  assert.equal(welcomePath("something_new"), "/patient");
  assert.equal(welcomePath(undefined), "/patient");
  assert.equal(isWelcomeSlug("../profile"), false);
  assert.equal(onboardingCard(null), null);
  assert.equal(onboardingCard({ next_step: "done" }), null);
});

test("the home card exists for every unfinished step and links into the flow", () => {
  for (const step of NEXT_STEPS.filter((s) => s !== "done")) {
    const card = onboardingCard({ next_step: step });
    assert.ok(card, step);
    assert.equal(card.href, welcomePath(step));
    assert.ok(card.title && card.description && card.action, `${step} has copy`);
    assert.ok(card.percent >= 0 && card.percent < 100, `${step} progress is below 100`);
    assert.doesNotMatch(card.title + card.description, /grantee|facility membership|RLS|onboarding/i, `${step} copy is plain language`);
  }
});

test("CNIC and B-form input is 13 digits, dashes and spaces allowed", () => {
  assert.equal(normalizeIdentifier("35202-1234567-1"), "3520212345671");
  assert.equal(normalizeIdentifier(" 3520212345671 "), "3520212345671");
  assert.equal(normalizeIdentifier("35202 1234567 1"), "3520212345671");
  assert.equal(normalizeIdentifier("35202-1234567"), null);
  assert.equal(normalizeIdentifier("352021234567123"), null);
  assert.equal(normalizeIdentifier("35202-1234567-X"), null);
  assert.equal(normalizeIdentifier(null), null);
});

test("only the four contract reasons stand in for an ID document", () => {
  for (const reason of ["not_issued_yet", "child_without_bform", "lost_or_expired", "will_show_at_visit"]) {
    assert.equal(isNoIdReason(reason), true, reason);
  }
  assert.equal(isNoIdReason("no_reason"), false);
  assert.equal(isNoIdReason(""), false);
});

test("claim screens never take the record id from the form or the URL", () => {
  const actions = readFileSync(new URL("../src/app/(patient)/patient/welcome/actions.ts", import.meta.url), "utf8");
  assert.doesNotMatch(actions, /formData\.get\("(patientId|claimPatientId)"\)/);
  assert.match(actions, /state\.candidate\?\.patient_id/);
  assert.doesNotMatch(page + actions, /probe_id|probe_masked|probe_initials/, "no masked data in URLs");
});
