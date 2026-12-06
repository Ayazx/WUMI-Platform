import { expect, test } from "@playwright/test";

const encounter = process.env.WUMI_TEST_DENTAL_ENCOUNTER;
const service = process.env.WUMI_TEST_DENTAL_SERVICE;

test("clinician can organize priced treatment and maintain an external study reference", async ({ page, baseURL }) => {
  test.skip(!encounter || !service, "Use an isolated dental rehearsal fixture.");
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
  const dental = `/visits/${encounter}/dental`;
  await page.goto(dental);
  await page.locator("select[name=service]").selectOption(service!);
  await page.getByLabel("Tooth number (FDI)").fill("46");
  await page.locator("form").filter({ has: page.getByRole("button", { name: "Save for patient review" }) }).locator("select[name=surface]").selectOption("occlusal");
  await page.getByRole("button", { name: "Save for patient review" }).click();
  await expect(page.locator("li").filter({ hasText: "Tooth 46" })).toHaveCount(1);

  await page.getByRole("link", { name: "Treatment plan", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Treatment plan" })).toBeVisible();
  const title = `Synthetic restorative plan ${Date.now()}`;
  await page.getByLabel("Plan title").fill(title);
  await page.getByRole("button", { name: "Create plan" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const stage = page.locator("li").filter({ hasText: "Tooth 46" });
  await stage.locator("select[name=plan]").selectOption({ label: title });
  const booking = stage.locator("select[name=appointment] option").nth(1);
  await expect(booking).toHaveCount(1);
  const bookedDate = await booking.innerText();
  await stage.locator("select[name=appointment]").selectOption({ index: 1 });
  await stage.getByRole("button", { name: "Update stage plan" }).click();
  const plan = page.locator("section").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(plan).toContainText("Tooth 46");
  await expect(plan).toContainText("Total estimate");
  await expect(plan).toContainText(bookedDate);

  await page.goto(dental);
  await page.getByRole("link", { name: "Imaging references" }).click();
  await expect(page.getByRole("heading", { name: "Imaging references", exact: true })).toBeVisible();
  const reference = `SYN-XR-${Date.now()}`;
  await page.getByLabel("Imaging system code").fill("demo-pacs");
  await page.getByLabel("External study reference").fill(reference);
  await page.locator("select[name=modality]").selectOption("panoramic");
  await page.getByLabel("Study date").fill(new Date(Date.now() - 86_400_000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Link study" }).click();
  const study = page.locator("li").filter({ hasText: reference });
  await expect(study).toContainText("Panoramic radiograph");
  await study.getByRole("button", { name: "Withdraw link" }).click();
  await expect(study).toContainText("Link withdrawn");
});
