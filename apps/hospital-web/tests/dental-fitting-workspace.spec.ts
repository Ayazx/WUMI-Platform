import { expect, test } from "@playwright/test";
import { signInPatient, signInStaff } from "./support/staff";

const encounter = "d2500000-0000-0000-0000-000000000121";

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(({ baseURL }) => {
  test.skip(process.env.WUMI_TEST_DENTAL_HANDOFF !== "1", "Requires the isolated dental demo fixture.");
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
});

test("dentist sees the crown case in the treatment plan", async ({ page }) => {
  await signInStaff(page, "dentist@wumihealth.dev");
  await page.goto(`/visits/${encounter}/dental/plan`);
  await expect(page.getByRole("heading", { name: "Upper molar crown", exact: true })).toBeVisible();
  const stage = page.locator("li").filter({ hasText: "Crown fitting" });
  await expect(stage.getByText("Lab reference DEMO-CROWN-016")).toBeVisible();
  await expect(stage.getByText(/Dispatched · Due/)).toBeVisible();
  await expect(stage.getByRole("button", { name: "Accept lab work" })).toHaveCount(0);
});

test("reception can find the fitting, delay and alternate chair controls", async ({ page }) => {
  await signInStaff(page, "dental.reception@wumihealth.dev");
  await page.goto("/schedule/dental/lab");
  const caseRow = page.locator("li").filter({ hasText: "DEMO-CROWN-016" });
  await expect(caseRow.getByText("Due at or after the fitting")).toBeVisible();
  await expect(caseRow.getByText(/Fitting .* · booked · Operatory 1/)).toBeVisible();
  await caseRow.getByText("Revise lab due time").click();
  await expect(caseRow.getByLabel(/Revised due in/)).toBeVisible();
  await caseRow.getByText("Reassign fitting chair").click();
  await expect(caseRow.getByLabel("New fitting chair")).toContainText("Operatory 2");
});

test("patient sees separate quote acknowledgement and treatment approval", async ({ page }) => {
  await signInPatient(page, "dental.patient@wumihealth.dev");
  await page.goto("/patient/dental");
  const stage = page.locator("section").filter({ has: page.getByRole("heading", { name: "Crown fitting", exact: true }) });
  await expect(stage.getByRole("button", { name: "Acknowledge estimate" })).toBeVisible();
  await expect(stage.getByRole("button", { name: "Approve this stage" })).toBeVisible();
  await expect(stage.getByText("DEMO-CROWN-016")).toHaveCount(0);
});
