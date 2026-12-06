import { expect, type Page } from "@playwright/test";
import { openRoute, test } from "./support/release";

// Wave 13 T5: the "Find care" navigator with the AI flag OFF (the default): red-flag gate, category
// picker, closed questions, result, hand-off to the T4 directory. Runs at phone width too.
test.use({ role: "patient" });

async function answerQuestions(page: Page, answers: Record<string, string>) {
  for (const [label, value] of Object.entries(answers)) {
    await page.getByLabel(label).selectOption(value);
  }
}

test("the old symptom check redirects to Find care", async ({ page }) => {
  await page.goto("/patient/symptom-check");
  await expect(page).toHaveURL(/\/patient\/find-care/);
});

test("emergency path: a warning sign shows emergency numbers and no booking", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openRoute(page, "/patient/find-care", "Find the right care");
  await page.getByLabel("Chest pain or pressure").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Get emergency help now" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Call Rescue 1122/ }).first()).toHaveAttribute("href", "tel:1122");
  await expect(page.getByRole("link", { name: /Call Edhi ambulance/ })).toHaveAttribute("href", "tel:115");
  await expect(page.getByRole("link", { name: /^Find .* near you$/ })).toHaveCount(0);
  await expect(page.getByText("What is the problem about?")).toHaveCount(0);
});

test("dental path: tooth pain routes to a dentist", async ({ page }) => {
  await openRoute(page, "/patient/find-care", "Find the right care");
  await page.getByLabel("None of these are happening").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Toothache, gums or mouth").check();
  await answerQuestions(page, {
    "Who is this for? Choose their age.": "adult_18_64",
    Sex: "male",
    "How long has this been going on?": "days_4_7",
    "How bad is it right now, from 0 (none) to 10 (worst)?": "6",
    "Do they have a fever?": "no",
  });
  await page.getByRole("button", { name: "See my suggestion" }).click();
  await expect(page.getByText("Book a visit in the next few days", { exact: true })).toBeVisible();
  const find = page.getByRole("link", { name: "Find Operative Dentistry near you" });
  await expect(find).toHaveAttribute("href", "/find-care/operative-dentistry?kind=dentist");
  await expect(page.getByText("It is not a diagnosis.")).toBeVisible();
});

test("routine path: a two-week dry cough hands off to the directory filtered by specialty", async ({ page }) => {
  await openRoute(page, "/patient/find-care", "Find the right care");
  await page.getByLabel("None of these are happening").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Cough, breathing or chest").check();
  await answerQuestions(page, {
    "Who is this for? Choose their age.": "adult_18_64",
    Sex: "female",
    "Could they be pregnant?": "no",
    "How long has this been going on?": "weeks_1_4",
    "How bad is it right now, from 0 (none) to 10 (worst)?": "3",
    "Do they have a fever?": "no",
  });
  await page.getByRole("button", { name: "See my suggestion" }).click();
  await page.getByRole("link", { name: "Find Pulmonology near you" }).click();
  // T4 owns the directory and the booking hand-off from here (/find-care/[specialty] → /patient/book/[slug]).
  await expect(page).toHaveURL(/\/find-care\/pulmonology$/);
});
