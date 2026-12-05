import { expect, test } from "@playwright/test";

// These read the seeded dev fixtures, so they need a freshly reset database
// (`npx supabase db reset`). The demo walkthrough mutates the same rows — it books the day's open
// slots and closes the open encounter — so run this suite BEFORE the demo, or reset again.
//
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
  await expect(page.getByRole("heading", { name: "Waiting room" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Appointments for/ })).toBeVisible();
});

test("schedule shows either bookable slots or why there are none", async ({ page }) => {
  await page.goto(`/schedule?date=${NEXT_WEEKDAY}`);
  await expect(page.getByRole("heading", { name: "Book an appointment" })).toBeVisible();
  // Both outcomes are correct; a day whose windows are already booked must say so, not render blank.
  await expect(
    page.getByRole("heading", { name: /Open slots/ }).or(page.getByText(/No published availability/)),
  ).toBeVisible();
});

test("schedule resolves a patient by CNIC", async ({ page }) => {
  await page.goto(`/schedule?date=${NEXT_WEEKDAY}`);
  await page.getByLabel("CNIC or card").fill(CNIC);
  await page.getByRole("button", { name: "Find available times" }).click();
  const patientRecord = page.getByRole("link", { name: /Patient record/ });
  await expect(patientRecord).toHaveAttribute("href", `/patients/${PATIENT_ID}`);
  await expect(page.getByText("Dev Patient", { exact: true })).toBeVisible();
});

// Needs the seeded in-progress encounter: access to a chart comes from an open treatment
// relationship, so a patient whose visits are all signed and closed is deliberately not readable.
test("patient workspace shows the encounter form", async ({ page }) => {
  await page.goto(`/patients/${PATIENT_ID}`);
  await expect(page.getByRole("heading", { name: "Dev Patient" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Save visit note|Start visit and save note)$/ })).toBeVisible();
  await page.getByRole("tab", { name: "History" }).click();
  const history = page.getByRole("tabpanel", { name: "History" });
  await expect(history.getByRole("heading", { name: /Encounter history/ })).toBeVisible();
});

test("reception looks a patient up by CNIC", async ({ page }) => {
  await page.goto("/reception");
  await page.getByLabel("National ID (CNIC) or Wumi App ID").fill(CNIC);
  await page.getByRole("button", { name: "Find patient" }).click();
  // P-02 (…155): the desk gets identity, not the chart. The CNIC comes back masked and the birth date
  // is a year, and there is deliberately no link into the record.
  const row = page.getByRole("row", { name: /Dev Patient/ });
  await expect(row).toBeVisible();
  await expect(row.getByText(/\*\*\*\*-\d{4}/)).toBeVisible();
  await expect(row.getByText(/^19\d{2}$/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Open chart/ })).toHaveCount(0);
});

test("unknown identifier reports no record", async ({ page }) => {
  await page.goto(`/schedule?date=${NEXT_WEEKDAY}`);
  await page.getByLabel("CNIC or card").fill("99999-9999999-9");
  await page.getByRole("button", { name: "Find available times" }).click();
  await expect(page.getByText("No record found for that identifier.")).toBeVisible();
});
