import { expect, test } from "@playwright/test";
import { seedPassword } from "./support/staff";

test.use({ storageState: { cookies: [], origins: [] } });

test("a signed-out patient returns to the facility calendar and books, moves and cancels", async ({ page, baseURL }) => {
  const date = process.env.WUMI_TEST_WA_CALENDAR_DATE;
  test.skip(!date, "Use an isolated synthetic facility with active online resources.");
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
  const path = "/patient/appointments/self-service/00000000-0000-0000-0000-0000000000c1";
  await page.goto(`${path}/book`);
  await page.waitForURL("**/login");
  await page.getByLabel("Email address").fill("patient@wumihealth.dev");
  await page.getByLabel("Password", { exact: true }).fill(seedPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(path + "/book$"));
  await page.getByLabel("Clinic date").fill(date!);
  await page.getByRole("button", { name: "Check availability" }).click();
  await page.getByRole("button", { name: /Confirm booking at/ }).first().click();
  await expect(page.getByText("Your appointment was booked.", { exact: false })).toBeVisible();
  const first = new URL(page.url()).searchParams.get("receipt");
  expect(first).toBeTruthy();

  await page.goto(`${path}/move`);
  await page.locator("select[name=appointment]").selectOption(first!);
  await page.getByLabel("Clinic date").fill(date!);
  await page.getByRole("button", { name: "Check availability" }).click();
  await page.getByRole("button", { name: /Confirm move to/ }).first().click();
  await expect(page.getByText("Your appointment was moved.", { exact: false })).toBeVisible();
  const replacement = new URL(page.url()).searchParams.get("receipt");
  expect(replacement).toBeTruthy();
  expect(replacement).not.toBe(first);

  await page.goto(`${path}/cancel`);
  const cancellation = page.locator("form").filter({has: page.locator(`input[name=appointment][value="${replacement}"]`)});
  await cancellation.getByRole("button", { name: /Confirm cancellation/ }).click();
  await expect(page.getByText("Your appointment was cancelled.", { exact: false })).toBeVisible();
});
