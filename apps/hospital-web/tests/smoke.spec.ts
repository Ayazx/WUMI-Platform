import { expect, test } from "@playwright/test";

// Seeded dev fixtures (wumi-health/supabase/seed.sql).
const PATIENT_ID = "e0000000-0000-0000-0000-0000000000d1";
const CNIC = "35201-1222333-4";

// Availability is seeded Mon-Fri from "today", so a fixed date is a time bomb:
// this was 2026-11-09 and stopped finding slots three days later.
const NEXT_WEEKDAY = (() => {
  const d = new Date();
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
})();

test("queue renders the day board", async ({ page }) => {
  await page.goto("/queue");
  await expect(page.getByRole("heading", { name: "Front desk queue" })).toBeVisible();
  await expect(page.getByText(/on the board/)).toBeVisible();
});

test("schedule offers bookable slots", async ({ page }) => {
  await page.goto(`/schedule?date=${NEXT_WEEKDAY}`);
  await expect(page.getByRole("heading", { name: "Schedule" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Open slots/ })).toBeVisible();
  await expect(page.getByText(/^\d{2}:\d{2}–\d{2}:\d{2}$/).first()).toBeVisible();
});

test("schedule resolves a patient by CNIC", async ({ page }) => {
  await page.goto(`/schedule?date=${NEXT_WEEKDAY}&q=${encodeURIComponent(CNIC)}`);
  await expect(page.getByText("Dev Patient")).toBeVisible();
});

test("patient workspace shows the encounter form", async ({ page }) => {
  await page.goto(`/patients/${PATIENT_ID}`);
  await expect(page.getByRole("heading", { name: "Dev Patient" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save encounter" })).toBeVisible();
  await expect(page.getByText(/Encounter history/)).toBeVisible();
});

test("reception looks a patient up by CNIC", async ({ page }) => {
  await page.goto("/reception");
  await page.getByLabel("CNIC or card").fill(CNIC);
  await page.getByRole("button", { name: "Search" }).click();
  // The result card names the patient; never assert on a generated record id.
  await expect(page.getByRole("heading", { name: /Dev/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Open chart/ })).toBeVisible();
});

test("unknown identifier reports no record", async ({ page }) => {
  await page.goto("/schedule?date=2026-11-09&q=99999-9999999-9");
  await expect(page.getByText("No record found for that identifier.")).toBeVisible();
});
