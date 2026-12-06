import { expect, test } from "@playwright/test";

const date = process.env.WUMI_TEST_DENTAL_DATE;
const cnic = process.env.WUMI_TEST_DENTAL_CNIC;
const facilityId = process.env.WUMI_TEST_DENTAL_FACILITY;
const chairId = process.env.WUMI_TEST_DENTAL_CHAIR;
const assistantId = process.env.WUMI_TEST_DENTAL_ASSISTANT;
const practitionerId = process.env.WUMI_TEST_DENTAL_DENTIST;

test("clinic admin configures a chair and books a patient from the dental waitlist", async ({ page, baseURL }) => {
  test.skip(!date || !cnic || !facilityId || !chairId || !assistantId || !practitionerId,
    "An isolated synthetic dental fixture is required.");
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");

  await page.goto("/schedule/dental");
  const facility = page.locator("#active-facility");
  if (await facility.isVisible() && await facility.inputValue() !== facilityId) {
    await facility.selectOption(facilityId!);
    await page.getByRole("button", { name: "Switch facility" }).click();
    await page.waitForURL((url) => url.pathname === "/");
    await page.goto("/schedule/dental");
  }

  const chair = page.locator("details").filter({ has: page.locator(`input[name="resourceId"][value="${chairId}"]`) });
  await chair.locator("summary").click();
  await chair.getByLabel("Cleanup minutes").fill("10");
  await chair.getByRole("button", { name: "Save availability" }).click();
  await expect(page.getByText("Resource availability saved.", { exact: true })).toBeVisible();
  await chair.locator("summary").click();
  await expect(chair.getByLabel("Cleanup minutes")).toHaveValue("10");

  await page.getByLabel("Patient CNIC or health card token").fill(cnic!);
  await page.getByRole("button", { name: "Find patient" }).click();
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add selected patient" }) });
  await add.getByLabel("Earliest appointment date").fill(date!);
  await add.getByRole("button", { name: "Add selected patient" }).click();
  await expect(page.getByText("Patient added to the waitlist.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Find a slot", exact: true }).first().click();
  await expect(page.getByText(`Waitlisted from ${date}`, { exact: false })).toBeVisible();

  const availability = page.locator("form").filter({ has: page.getByRole("button", { name: "Check availability" }) });
  await availability.getByRole("combobox", { name: "Dentist", exact: true }).selectOption(practitionerId!);
  await availability.getByRole("combobox", { name: "Chair", exact: true }).selectOption(chairId!);
  await availability.getByRole("combobox", { name: "Assistant", exact: true }).selectOption(assistantId!);
  await availability.getByRole("button", { name: "Check availability" }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("chair") === chairId && url.searchParams.has("waitlist"));
  await page.getByRole("button", { name: /^Book .+ to .+$/ }).first().click();
  await expect(page).toHaveURL((url) => url.pathname === "/queue" && url.searchParams.get("ok") === "booked");

  await page.goto("/schedule/dental");
  await expect(page.getByText("No patients waiting for a slot.", { exact: true })).toBeVisible();
});
