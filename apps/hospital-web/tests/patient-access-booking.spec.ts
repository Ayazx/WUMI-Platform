import { expect, type Page } from "@playwright/test";
import { openRoute, test } from "./support/release";

const clinicId = "00000000-0000-0000-0000-0000000000c1";

test.use({ role: "patient" });

function futureWeekday(offset: number) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

async function selectPublishedTime(page: Page, date: string) {
  await page.getByLabel("Preferred date").fill(date);
  await page.getByRole("button", { name: "Find slots" }).click();
  const slots = page.getByRole("button", { name: /^\d{2}:\d{2}–\d{2}:\d{2}$/ });
  await expect(slots.first(), "synthetic clinic should have a published time").toBeVisible();
  await slots.first().click();
}

test("a patient gets confirmed receipts for booking, moving, and cancelling", async ({ page }) => {
  const description = `Synthetic access check ${Date.now()}`;

  await openRoute(page, "/patient/appointments", "Appointments");
  // Use the seeded primary-care facility and selected doctor; don't assume option order.
  const provider = page.getByLabel("Clinician", { exact: true });
  const seededDoctor = provider.locator("option", { hasText: /Dev Doctor/ }).first();
  const recordedDoctor = await seededDoctor.getAttribute("value");
  expect(recordedDoctor, "seeded Dev Doctor ID").toBeTruthy();
  await provider.selectOption(recordedDoctor!);
  await page.getByLabel("Clinic / Hospital", { exact: true }).selectOption(clinicId);
  await selectPublishedTime(page, futureWeekday(2));
  await page.getByLabel("Reason for visit (optional)").fill(description);
  await page.getByRole("button", { name: "Confirm appointment", exact: true }).click();
  await expect(page.getByText("The appointment was booked.", { exact: true })).toBeVisible();

  const appointment = page.locator("li", { hasText: description }).first();
  await appointment.getByRole("link", { name: "Change appointment time" }).click();
  await expect(page.getByRole("heading", { name: "Change appointment time", exact: true })).toBeVisible();
  await selectPublishedTime(page, futureWeekday(5));
  await page.getByRole("button", { name: "Confirm new time", exact: true }).click();
  await expect(page.getByText("The new appointment time was confirmed.", { exact: true })).toBeVisible();

  await appointment.getByText("Cancel appointment", { exact: true }).click();
  await appointment.getByRole("button", { name: "Confirm cancellation", exact: true }).click();
  await expect(page.getByText("The appointment was cancelled.", { exact: true })).toBeVisible();
});
