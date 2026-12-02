import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * WCAG 2.2 AA gate for the workstation routes that exist.
 * A route is added here in the same PR that ships it (WF route contract).
 */
const routes = [
  "/",
  "/queue",
  "/reception",
  "/reception/register",
  "/schedule",
  "/worklist",
  "/billing",
  "/rails",
  "/lab",
  "/pharmacy",
  "/login",
  "/login/mfa",
  // Served while the server cannot be reached; static, but it is a screen staff will see.
  "/unavailable",
  // The merge desk (ADR-0012) — a screen an administrator uses alone.
  "/merge",
  // P-07: the operations desk — freeze control, incident list, incident log.
  "/operations",
  // P-01: the device list a person uses to sign themselves out elsewhere.
  "/sessions",
  "/patients/e0000000-0000-0000-0000-0000000000d1",
  // Seeded issued invoice (G-21): a stable id, not a live one.
  "/billing/b1000000-0000-0000-0000-000000000001",
  // The receipt is a print surface: a second rendering of the same money facts.
  "/billing/b1000000-0000-0000-0000-000000000001/receipt",
  // Seeded lab order already claimed by the lab facility.
  "/lab/5a000000-0000-0000-0000-0000000000a3",
  "/outbox",
  "/verify",
  "/visits/ec000000-0000-0000-0000-0000000000f6",
  "/patient/family",
];

for (const route of routes) {
  test(`a11y: ${route} has no serious or critical violations`, async ({ page }) => {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined)),
      ),
    );
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    const blocking = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );

    expect(
      blocking.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
      })),
    ).toEqual([]);
  });
}
