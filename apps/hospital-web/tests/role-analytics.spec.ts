import { expect } from "@playwright/test";
import { test } from "./support/release";

test.describe("clinic admin analytics & operations break-glass queue", () => {
  test.use({ role: "clinic.admin" });

  test("Analytics sidebar link opens /dashboard, switches 7D/14D/30D and all role tabs with clean SVG charts, and /operations renders #break-glass-queue", async ({
    page,
  }) => {
    // 1. Top-level Analytics sidebar link is visible immediately on /
    await page.goto("/");
    const analyticsNavLink = page
      .getByRole("navigation", { name: "Main", exact: true })
      .getByRole("link", { name: "Analytics", exact: true });
    await expect(analyticsNavLink).toBeVisible();

    // 2. Navigate to /dashboard
    await analyticsNavLink.click();
    await expect(page).toHaveURL((url) => url.pathname === "/dashboard");
    await expect(page.getByRole("heading", { name: "Analytics" })).toBeVisible();

    // 3. Switch timeframes: 7D, 14D, 30D
    const timeframeGroup = page.getByRole("group", { name: "Analytics timeframe" });
    await expect(timeframeGroup).toBeVisible();

    for (const [label, days] of [
      ["7D", "7"],
      ["14D", "14"],
      ["30D", "30"],
      ["90D", "90"],
    ] as const) {
      await timeframeGroup.getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(
        (url) => url.pathname === "/dashboard" && url.searchParams.get("days") === days,
      );
      await expect(timeframeGroup.getByRole("link", { name: label, exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(page.locator("svg title")).toHaveCount(0);
    }

    // 4. Switch role tabs: Clinic, Doctor ("Clinical"), Lab, Pharmacy, Front Desk
    const roleNav = page.getByRole("navigation", { name: "Analytics role views" });
    await expect(roleNav).toBeVisible();

    const roleTabs = [
      { label: "Clinic", view: "clinic", sectionHeading: /Appointments and visits/ },
      { label: "Clinical", view: "doctor", sectionHeading: /Common diagnoses/ },
      { label: "Lab", view: "lab", sectionHeading: /Lab orders and reports/ },
      { label: "Pharmacy", view: "pharmacy", sectionHeading: /Prescriptions and dispenses/ },
      { label: "Front Desk", view: "front_desk", sectionHeading: /Arrivals & Bookings/ },
    ] as const;

    for (const tab of roleTabs) {
      await roleNav.getByRole("link", { name: tab.label, exact: true }).click();
      await expect(page).toHaveURL(
        (url) => url.pathname === "/dashboard" && url.searchParams.get("view") === tab.view,
      );
      await expect(roleNav.getByRole("link", { name: tab.label, exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(page.getByRole("heading", { name: tab.sectionHeading }).first()).toBeVisible();

      // Verify SVG charts render cleanly with zero <title> inside <svg>
      const chartSvgs = page.locator('svg[role="img"]');
      expect(await chartSvgs.count()).toBeGreaterThan(0);
      await expect(chartSvgs.first()).toBeVisible();
      await expect(page.locator("svg title")).toHaveCount(0);
    }

    // 5. Visit /operations and verify Break-Glass Review Queue renders cleanly
    await page.goto("/operations");
    await expect(page.getByRole("heading", { name: "Operations" })).toBeVisible();
    const breakGlassQueue = page.locator("#break-glass-queue");
    await expect(breakGlassQueue).toBeVisible();
    await expect(
      breakGlassQueue.getByRole("heading", { name: "Review emergency access" }),
    ).toBeVisible();
  });
});

test.describe("clinician worklist provider badge modal", () => {
  test.use({ role: "doctor" });

  test("My Provider Badge opens accessible QR modal and closes via Escape and close button", async ({
    page,
  }) => {
    await page.goto("/worklist");
    await expect(page.getByRole("heading", { name: "My clinical work" })).toBeVisible();

    const trigger = page.getByRole("button", { name: "Show my provider badge" });
    await expect(trigger).toBeVisible();
    await trigger.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Provider Consent Badge" })).toBeVisible();
    await expect(
      dialog.locator('svg[role="img"][aria-label="Scannable provider consent badge QR code"]'),
    ).toBeVisible();
    await expect(dialog.locator("svg title")).toHaveCount(0);

    // Close via Escape
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    // Re-open and close via close button
    await trigger.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close provider badge modal" }).click();
    await expect(dialog).toHaveCount(0);
  });
});
