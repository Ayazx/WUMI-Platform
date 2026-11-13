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

test("an unknown code still says something, and names itself", () => {
  expect(refusal("brand_new_code")).toBe("Something went wrong (brand_new_code).");
  expect(refusal(null)).toBe("Something went wrong. Try again.");
});
