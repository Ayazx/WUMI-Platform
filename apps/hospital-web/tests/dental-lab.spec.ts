import { expect, test } from "@playwright/test";

test("front desk tracks dispatch, receipt and a remake against a dental fitting", async ({ page, baseURL }) => {
  test.skip(process.env.WUMI_TEST_DENTAL_LAB !== "1", "Requires a fresh synthetic facility with a booked dental fitting.");
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
  await page.goto("/schedule/dental/lab");
  const ref = `SYN-CROWN-${Date.now()}`;
  const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const entry = page.locator("form").filter({ has: page.getByRole("button", { name: "Add lab case" }) });
  await entry.locator("select[name=appointment]").selectOption({ index: 1 });
  await entry.getByLabel("Laboratory").fill("Synthetic Crown Lab");
  await entry.getByLabel("Lab reference").fill(ref);
  await entry.locator('input[name="due"]').fill(`${day}T10:00`);
  await entry.getByRole("button", { name: "Add lab case" }).click();
  const item = page.locator("li").filter({ hasText: ref });
  await expect(item).toContainText("Awaiting dispatch");
  await item.getByRole("button", { name: "Mark dispatched" }).click();
  await expect(item.getByText("Synthetic Crown Lab · Dispatched", { exact: true })).toBeVisible();
  await item.getByRole("button", { name: "Mark received" }).click();
  await expect(item).toContainText("Synthetic Crown Lab · Received");
  await item.locator('input[name="due"]').fill(`${day}T11:00`);
  await item.getByRole("button", { name: "Request remake" }).click();
  await expect(item).toContainText("Remake requested");
});
