import { expect } from "@playwright/test";
import { routeBundle } from "../scripts/client-bundles.mjs";
import { readFileSync } from "node:fs";
import { authThemes, chart, invoice, labOrder, openRoute, scanAA, test, themes, type Role } from "./support/release";

type ThemeScanMode = boolean | "auth";
type Screen = [role: Role, path: string, heading: string | RegExp, scanThemes?: ThemeScanMode];

const screens: Screen[] = [
  ["doctor", "/", "Clinician actions"],
  ["doctor", chart, "Dev Patient", true],
  ["doctor", "/visits/ec000000-0000-0000-0000-0000000000f6", "One visit"],
  ["doctor", "/worklist", "Clinician worklist"],
  ["doctor", "/sessions", "Sessions"],
  ["doctor", "/outbox", "Offline queue"],
  ["nurse", "/queue", "Front desk queue"],
  ["nurse", "/schedule", "Schedule"],
  ["nurse", "/reception", "Patient lookup"],
  ["nurse", "/reception/register", "Register patient"],
  ["lab.tech", "/lab", "Routed diagnostic orders", true],
  ["lab.tech", labOrder, "Analyte results", true],
  ["pharmacist", "/pharmacy", "Prescription queue", true],
  ["clinic.admin", "/billing", "Invoices"],
  ["clinic.admin", invoice, "Line items"],
  ["clinic.admin", invoice + "/receipt", /^(Statement|Receipt) INV-SEED-00001/],
  ["clinic.admin", "/rails", "Ledger entries", true],
  ["clinic.admin", "/staff", "Facility staff directory"],
  ["clinic.admin", "/staff/d0000000-0000-0000-0000-000000000002", "Apply permission override", true],
  ["clinic.admin", "/merge", "Duplicate merge request"],
  ["clinic.admin", "/operations", "Operations"],
  ["clinic.admin", "/dashboard", "14-Day Patient Flow & Encounters", true],
  ["clinic.admin", "/verify", "Verify certificate", true],
  ["clinic.admin", "/onboarding/register-organization", "Register organization"],
  ["superadmin", "/platform", /Pending verification/],
  ["patient", "/patient", /^Welcome back,/, true],
  ["patient", "/patient/card", "Health Card & QR", true],
  ["patient", "/patient/records", "Medical Timeline", true],
  ["patient", "/patient/reports", "Lab Reports", true],
  ["patient", "/patient/medications", "Medications & Info", true],
  ["patient", "/patient/appointments", "Appointments", true],
  ["patient", "/patient/messages", "Messages", true],
  ["patient", "/patient/family", "Family & Dependents", true],
  ["patient", "/patient/consents", "Consents & Vault", true],
  ["patient", "/patient/access-history", "Who Viewed My Record", true],
  ["patient", "/patient/billing", "Invoices & Receipts", true],
  ["patient", "/patient/profile", "Profile & Claim", true],
  ["patient", "/patient/security", "Security & Sessions", true],
  ["public", "/login", "Workstation sign in", "auth"],
  ["public", "/login/forgot-password", "Forgot password", "auth"],
  ["public", "/login/reset-password", "Set new password", "auth"],
  ["public", "/login/mfa", "Two-factor verification", "auth"],
  ["public", "/register", "Create patient account", "auth"],
  ["public", "/unavailable", "The workstation cannot reach the server"],
];

test("every built UI route has a browser health check", () => {
  const manifest: Record<string, string> = JSON.parse(readFileSync(".next/app-path-routes-manifest.json", "utf8"));
  const pages = Object.entries(manifest).filter(([key, path]) => key.endsWith("/page") && !path.startsWith("/_"));
  const normalize = (path: string) => path.replace(/\[[^/]+\]|[0-9a-f-]{36}/g, ":id");
  expect(screens.map(([, path]) => normalize(path)).sort()).toEqual(pages.map(([, path]) => normalize(path)).sort());
});

for (const [role, path, heading, scanThemes] of screens) {
  test.describe(path, () => {
    test.use({ role });
    const themeList =
      scanThemes === "auth" ? authThemes : scanThemes ? themes : ([undefined] as const);
    for (const theme of themeList) {
      test(theme ? `runtime and WCAG AA (${theme})` : "runtime", async ({ page }, testInfo) => {
        await openRoute(page, path, heading, theme);
        if (scanThemes === "auth") {
          await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveCount(0);
          await expect(page.getByRole("menu", { name: "Workstation themes" })).toHaveCount(0);
        }
        if (!theme || theme === "dark") {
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
        if (theme) await scanAA(page);
      });
    }
  });
}
