import { expect, test } from "@playwright/test";

const fixture = {
  cnic: process.env.WUMI_TEST_DENTAL_CNIC,
  date: process.env.WUMI_TEST_DENTAL_DATE,
  facilityId: process.env.WUMI_TEST_DENTAL_FACILITY,
  practitioner: process.env.WUMI_TEST_DENTAL_DENTIST,
  chair: process.env.WUMI_TEST_DENTAL_CHAIR,
  assistant: process.env.WUMI_TEST_DENTAL_ASSISTANT,
};

test("reception books joint dental availability through the existing waiting room", async ({ page, baseURL }) => {
  test.skip(Object.values(fixture).some((value) => !value), "An isolated synthetic dental fixture is required.");
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");

  await page.goto("/schedule");
  const facility = page.locator("#active-facility");
  if (await facility.isVisible()) {
    const currentFacility = await facility.inputValue();
    if (currentFacility !== fixture.facilityId) {
      await facility.selectOption(fixture.facilityId!);
      await page.getByRole("button", { name: "Switch facility" }).click();
      await page.waitForURL((url) => url.pathname === "/");
      await page.goto("/schedule");
    }
  }
  await page.getByRole("link", { name: "Dental schedule", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dental schedule", exact: true })).toBeVisible();

  const availability = page.locator("form").filter({ has: page.getByRole("button", { name: "Check availability" }) });
  await availability.getByLabel("Date", { exact: true }).fill(fixture.date!);
  await availability.getByRole("combobox", { name: "Dentist", exact: true }).selectOption(fixture.practitioner!);
  await availability.getByRole("combobox", { name: "Chair", exact: true }).selectOption(fixture.chair!);
  await availability.getByRole("combobox", { name: "Assistant", exact: true }).selectOption(fixture.assistant!);
  await page.getByRole("button", { name: "Check availability" }).click();
  await expect(page).toHaveURL((url) =>
    url.searchParams.get("date") === fixture.date &&
    url.searchParams.get("chair") === fixture.chair &&
    url.searchParams.get("assistant") === fixture.assistant,
  );

  await page.getByLabel("Patient CNIC or health card token").fill(fixture.cnic!);
  await page.getByRole("button", { name: "Find patient" }).click();
  await expect(page.getByRole("button", { name: "Change patient" })).toBeVisible();
  expect(page.url()).not.toContain(fixture.cnic!);

  const booking = page.getByRole("button", { name: /^Book .+ to .+$/ }).first();
  await expect(booking).toBeEnabled();
  const patientId = await booking.locator("..").locator('input[name="patientId"]').inputValue();
  await booking.click();

  await expect(page).toHaveURL((url) =>
    url.pathname === "/queue" && url.searchParams.get("date") === fixture.date && url.searchParams.get("ok") === "booked",
  );
  await expect(page.getByRole("status").filter({ hasText: "Appointment booked" })).toBeVisible();
  await expect(page.locator("tr", { has: page.locator(`a[href="/patients/${patientId}"]`) }).first()).toBeVisible();
});
