import { expect } from "@playwright/test";
import { routeBundle } from "../scripts/client-bundles.mjs";
import { readFileSync } from "node:fs";
import { authThemes, chart, invoice, labOrder, openRoute, scanAA, test, themes, type Role } from "./support/release";

type Screen = [role: Role, path: string, heading: string | RegExp];
const desktopWidth = 1440;
const widths = [390, desktopWidth] as const;

const screens: Screen[] = [
  ["doctor", "/", "Clinician actions"],
  ["doctor", chart, "Dev Patient"],
  ["doctor", "/visits/ec000000-0000-0000-0000-0000000000f6", "Signed visit"],
  ["doctor", "/worklist", "My clinical work"],
  ["doctor", "/sessions", "Signed-in devices"],
  ["doctor", "/outbox", "Sync status"],
  ["nurse", "/queue", "Waiting room"],
  ["nurse", "/schedule", "Book an appointment"],
  ["nurse", "/reception", "Find a patient"],
  ["nurse", "/reception/register", "Register patient"],
  ["lab.tech", "/lab", "Lab orders"],
  ["lab.tech", labOrder, /^(Enter results|Released results|Saved results)$/],
  ["pharmacist", "/pharmacy", "Prescription queue"],
  ["clinic.admin", "/billing", "Invoices"],
  ["clinic.admin", invoice, "Line items"],
  ["clinic.admin", invoice + "/receipt", /^(Statement|Receipt) INV-SEED-00001/],
  ["clinic.admin", "/rails", "Payments & settlements"],
  ["clinic.admin", "/staff", "Facility staff directory"],
  ["clinic.admin", "/staff/d0000000-0000-0000-0000-000000000002", "Apply permission override"],
  ["clinic.admin", "/merge", "Duplicate merge request"],
  ["clinic.admin", "/operations", "Operations"],
  ["clinic.admin", "/dashboard", "Analytics"],
  ["clinic.admin", "/verify", "Verify certificate"],
  ["clinic.admin", "/onboarding/register-organization", "Register organization"],
  ["superadmin", "/platform", /Organizations awaiting approval/],
  ["patient", "/patient", "Your health overview"],
  ["patient", "/patient/card", "Health card"],
  ["patient", "/patient/records", "My records"],
  ["patient", "/patient/reports", "Lab Reports"],
  ["patient", "/patient/medications", "My medicines"],
  ["patient", "/patient/appointments", "Appointments"],
  ["patient", "/patient/messages", "Care team messages"],
  ["patient", "/patient/family", "Family and caregivers"],
  ["patient", "/patient/consents", "Record sharing"],
  ["patient", "/patient/access-history", "Who viewed my record"],
  ["patient", "/patient/billing", "My bills and receipts"],
  ["patient", "/patient/profile", "My profile"],
  ["patient", "/patient/security", "Account security"],
  ["public", "/login", "Sign in to Wumi Health"],
  ["public", "/login/forgot-password", "Forgot password"],
  ["public", "/login/reset-password", "Set new password"],
  ["public", "/login/mfa", "Verify your sign-in"],
  ["public", "/register", "Create a patient account"],
  ["public", "/unavailable", "Connection unavailable"],
];

test("every built UI route has a browser health check", () => {
  const manifest: Record<string, string> = JSON.parse(readFileSync(".next/app-path-routes-manifest.json", "utf8"));
  const pages = Object.entries(manifest).filter(([key, path]) => key.endsWith("/page") && !path.startsWith("/_"));
  const normalize = (path: string) => path.replace(/\[[^/]+\]|[0-9a-f-]{36}/g, ":id");
  expect(screens.map(([, path]) => normalize(path)).sort()).toEqual(pages.map(([, path]) => normalize(path)).sort());
});

for (const [role, path, heading] of screens) {
  test.describe(path, { tag: role === "public" ? "@public" : "@authenticated" }, () => {
    test.use({ role });
    for (const width of widths) {
      for (const theme of role === "public" ? authThemes : themes) {
        test(`runtime, layout and WCAG AA (${width}px, ${theme})`, async ({ page }, testInfo) => {
          test.setTimeout(90_000);
          await page.setViewportSize({ width, height: 900 });
          await openRoute(page, path, heading, theme);
          if (path === "/reception") {
            await expect(page.getByRole("heading", { name: "Find by national ID, App ID, or health card" })).toBeVisible();
            await expect(page.getByText(/Your role cannot open patient records/)).toHaveCount(0);
          }
          const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
          expect(scrollWidth, "The page must fit its viewport").toBeLessThanOrEqual(width);
          if (role === "public") {
            await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveCount(0);
            await expect(page.getByRole("menu", { name: "Workstation themes" })).toHaveCount(0);
          }
          if (width === desktopWidth && theme === "dark") {
            const paths = await page.evaluate(() => {
              const preloads = new Set(Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="script"]'), link => link.href));
              return (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
                .filter(entry => entry.initiatorType === "script" || preloads.has(entry.name))
                .map(entry => new URL(entry.name))
                .filter(url => url.origin === location.origin && url.pathname.startsWith("/_next/static/chunks/") && url.pathname.endsWith(".js"))
                .map(url => url.pathname);
            });
            const bundle = routeBundle(paths);
            await testInfo.attach("route-bundle", { body: JSON.stringify({ path, ...bundle }), contentType: "application/json" });
            console.info(`Route JS ${path}: ${bundle.raw} raw bytes, ${bundle.gzip} gzip bytes`);
          }
          await scanAA(page);
        });
      }
    }
  });
}
