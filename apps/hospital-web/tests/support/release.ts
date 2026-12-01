import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type BrowserContext, type Page } from "@playwright/test";
import { signInPatient, signInStaff } from "./staff";

export const chart = "/patients/e0000000-0000-0000-0000-0000000000d1";
export const labOrder = "/lab/5a000000-0000-0000-0000-0000000000a3";
export const invoice = "/billing/b1000000-0000-0000-0000-000000000001";
export const themes = ["dark", "light", "sky", "navy"] as const;
export const authThemes = ["dark", "light"] as const;
type Theme = (typeof themes)[number];
export type Role =
  | "doctor"
  | "lab.tech"
  | "pharmacist"
  | "clinic.admin"
  | "nurse"
  | "superadmin"
  | "patient"
  | "public";
type State = Awaited<ReturnType<BrowserContext["storageState"]>>;
const empty = { cookies: [], origins: [] };

export const test = base.extend<{ role: Role }, { sessions: Map<Role, State> }>({
  role: ["doctor", { option: true }],
  sessions: [async ({}, provide) => { await provide(new Map()); }, { scope: "worker" }],
  storageState: async ({ browser, baseURL, sessions, role }, provide) => {
    if (role === "doctor") return provide("tests/.auth/state.json");
    if (role === "public") return provide(empty);
    if (!sessions.has(role)) {
      const context = await browser.newContext({ baseURL, storageState: empty });
      try {
        if (role === "patient") {
          await signInPatient(await context.newPage(), "patient@wumihealth.dev");
        } else {
          await signInStaff(await context.newPage(), role + "@wumihealth.dev");
        }
        sessions.set(role, await context.storageState());
      } finally {
        await context.close();
      }
    }
    await provide(sessions.get(role)!);
  },
  page: async ({ page }, provide) => {
    const issues: string[] = [];
    page.on("console", message => {
      if (message.type() === "error" || (message.type() === "warning" &&
          /hydrat|server.rendered|did not match|react.dev\/errors\/(418|42[1-5])/i.test(message.text()))) {
        issues.push(message.type() + ": " + message.text());
      }
    });
    page.on("pageerror", error => issues.push(error.toString()));
    await provide(page);
    expect(issues, "Browser errors and React hydration warnings").toEqual([]);
  },
});

export async function openRoute(page: Page, path: string, heading: string | RegExp, theme?: Theme) {
  if (theme) {
    await page.addInitScript(value => {
      localStorage.setItem("wumi-theme", value);
      if (value === "dark" || value === "light") {
        document.cookie = `wumi_site_theme=${value}; Path=/; SameSite=Lax`;
      }
    }, theme);
  }
  const response = await page.goto(path);
  expect(response?.status(), path).toBe(200);
  await expect(page).toHaveURL(url => url.pathname === path);
  await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  if (theme) await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

export async function scanAA(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
    .analyze();
  expect(results.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })))
    .toEqual([]);
}
