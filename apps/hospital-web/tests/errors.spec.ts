import { expect, test } from "@playwright/test";
import { refusal } from "../src/lib/errors";

/**
 * Every screen shows its failures through refusal(), so these three shapes are the
 * whole error vocabulary: a known code, an unknown one, and a dead connection.
 */
test("a known refusal code becomes a sentence and keeps the code", () => {
  const text = refusal("reauth_required");
  expect(text).toContain("That one was not accepted");
  expect(text).toContain("(reauth_required)");
});

test("a dropped connection does not read as a permission problem", () => {
  for (const raw of ["TypeError: fetch failed", "Failed to fetch", "connect ECONNREFUSED 127.0.0.1:64321"]) {
    const text = refusal(raw);
    expect(text, raw).toContain("cannot reach the server");
    expect(text, raw).not.toContain("Something went wrong");
  }
});

test("unknown or missing details use the same public recovery message", () => {
  const message = "The request could not be completed. Try again or contact your facility administrator. (request_failed)";
  for (const detail of ["brand_new_code", "Unexpected detail: synthetic-private-value", null]) {
    expect(refusal(detail)).toBe(message);
  }
});

test("billing refusals returned as a reason read as sentences, not request_failed", () => {
  for (const code of ["exceeds_outstanding", "invoice_not_payable", "not_draft", "empty_invoice", "has_payments", "already_void", "service_not_found"]) {
    expect(refusal(code), code).not.toContain("request_failed");
  }
});
