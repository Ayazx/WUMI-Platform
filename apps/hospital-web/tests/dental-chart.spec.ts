import { expect, test } from "@playwright/test";

const encounter = process.env.WUMI_TEST_DENTAL_CHART_ENCOUNTER;

test("the clinician charts both dentitions and preserves finding and six-site measurement revisions", async ({ page, baseURL }) => {
  test.skip(!encounter, "An isolated synthetic dental chart visit is required.");
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
  test.setTimeout(60_000);
  await page.goto(`/visits/${encounter}/dental`);
  const chart = page.getByRole("region", { name: "Odontogram" });
  await expect(chart).toBeVisible();
  await expect(chart.getByRole("radio")).toHaveCount(52);

  await chart.getByRole("button", { name: "Primary", exact: true }).click();
  await expect(chart.getByRole("radio")).toHaveCount(20);
  const tooth55 = chart.getByRole("radio", { name: "Tooth 55", exact: true });
  await tooth55.focus();
  await tooth55.press("ArrowRight");
  await expect(chart.getByRole("radio", { name: "Tooth 54", exact: true })).toBeChecked();

  const findings = chart.getByRole("region", { name: "Chart findings" });
  await findings.getByRole("combobox", { name: "Surface" }).selectOption("occlusal");
  await findings.getByRole("combobox", { name: "Finding" }).selectOption("caries");
  await findings.getByRole("button", { name: "Record finding" }).click();
  await expect(findings.getByText("Occlusal · Caries", { exact: true })).toBeVisible();

  await findings.getByRole("button", { name: "Correct Occlusal finding" }).click();
  await findings.getByRole("combobox", { name: "Correction reason" }).selectOption("entry_error");
  await findings.getByRole("combobox", { name: "Finding" }).selectOption("restored");
  await findings.getByRole("button", { name: "Save correction" }).click();
  await expect(findings.getByText("Occlusal · Restored", { exact: true })).toBeVisible();
  await findings.getByText("Entry history (2)", { exact: true }).click();
  await expect(findings.getByText("Occlusal · Caries · Superseded")).toBeVisible();
  await expect(findings.getByText(/Dev Doctor|Staff ID/).first()).toBeVisible();

  await chart.getByRole("button", { name: "Permanent", exact: true }).click();
  await expect(chart.getByRole("radio")).toHaveCount(32);
  await chart.getByText("31", { exact: true }).click();
  await expect(chart.getByRole("radio", { name: "Tooth 31", exact: true })).toBeChecked();

  const measurements = chart.getByRole("region", { name: "Periodontal measurements" });
  for (const [i, value] of [2, 3, 4, 3, 2, 4].entries()) {
    await measurements.getByRole("spinbutton").nth(i).fill(String(value));
  }
  await measurements.getByRole("button", { name: "Record measurement" }).click();
  await expect(measurements.getByRole("button", { name: "Correct measurement" })).toBeVisible();
  await measurements.getByRole("button", { name: "Correct measurement" }).click();
  await measurements.getByRole("combobox", { name: "Correction reason" }).selectOption("measurement_error");
  await measurements.getByRole("spinbutton", { name: /^MB / }).fill("5");
  await measurements.getByRole("button", { name: "Save correction" }).click();
  await expect(measurements.getByText("5 mm", { exact: true })).toBeVisible();
  await measurements.getByText("Entry history (2)", { exact: true }).click();
  await expect(measurements.getByText(/MB 2 · B\/F 3.*Superseded/)).toBeVisible();
  await expect(measurements.getByText(/MB 5 · B\/F 3.*Current/)).toBeVisible();

  await page.reload();
  await expect(chart).toBeVisible();
  await chart.getByText("31", { exact: true }).click();
  await expect(measurements.getByText("5 mm", { exact: true })).toBeVisible();
  await chart.getByText("54", { exact: true }).click();
  await expect(findings.getByText("Occlusal · Restored", { exact: true })).toBeVisible();

  await findings.getByRole("button", { name: "Correct Occlusal finding" }).click();
  await findings.getByRole("combobox", { name: "Correction reason" }).selectOption("site_error");
  await findings.getByRole("combobox", { name: "Correct tooth number (FDI)" }).selectOption("53");
  await findings.getByRole("combobox", { name: "Surface" }).selectOption("incisal");
  await findings.getByRole("button", { name: "Save correction" }).click();
  await expect(findings.getByText("No current findings for this tooth.")).toBeVisible();

  await chart.getByText("53", { exact: true }).click();
  await expect(findings.getByText("Incisal · Restored", { exact: true })).toBeVisible();
  await findings.getByRole("button", { name: "Correct Incisal finding" }).click();
  await findings.getByRole("combobox", { name: "Correction reason" }).selectOption("entered_in_error");
  await findings.getByRole("button", { name: "Void entry" }).click();
  await expect(findings.getByText("No current findings for this tooth.")).toBeVisible();
  await findings.getByText("Entry history (2)", { exact: true }).click();
  await expect(findings.getByText("Incisal · Restored · Voided", { exact: true })).toBeVisible();

  await chart.getByText("31", { exact: true }).click();
  await measurements.getByRole("button", { name: "Record another measurement" }).click();
  for (const [i, value] of [0, 6, 7, 8, 9, 10].entries()) {
    await measurements.getByRole("spinbutton").nth(i).fill(String(value));
  }
  await measurements.getByRole("button", { name: "Record measurement" }).click();
  await expect(measurements.getByText("10 mm", { exact: true })).toBeVisible();
  await measurements.getByText("Entry history (3)", { exact: true }).click();
  await expect(measurements.getByText(/MB 5 · B\/F 3.*Previous measurement/)).toBeVisible();
});
