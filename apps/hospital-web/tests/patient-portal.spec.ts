import { expect } from "@playwright/test";
import { test } from "./support/release";
import { seedPassword } from "./support/staff";

test.describe("patient sign-in (AAL1 — no MFA wall)", () => {
  test.use({ role: "public" });

  test("patient@wumihealth.dev signs in directly to /patient without MFA redirect", async ({
    page,
  }) => {
    const visitedMfa: string[] = [];
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame() && frame.url().includes("/login/mfa")) {
        visitedMfa.push(frame.url());
      }
    });

    await page.goto("/login");
    await page.getByLabel("Email address").fill("patient@wumihealth.dev");
    await page.getByLabel("Password", { exact: true }).fill(seedPassword);
    await page.getByRole("button", { name: "Sign in" }).click();

    await page.waitForURL((url) => url.pathname === "/patient", { timeout: 30_000 });
    expect(visitedMfa).toEqual([]);
    await expect(page.getByRole("heading", { name: "Your health overview" })).toBeVisible();
    await page.getByText("Account and appearance", {exact:true}).click();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  });
});

test.describe("patient web portal flows & staff isolation", () => {
  test.use({ role: "patient" });

  test("Health Insights displays KPIs, interactive vitals switcher, and 30D/90D toggle", async ({
    page,
  }) => {
    await page.goto("/patient");
    await expect(page.getByRole("heading", { name: "Your health overview" })).toBeVisible();

    const nextVisit = page.getByRole("region", { name: "Your next appointment" });
    await expect(nextVisit).toBeVisible();
    await expect(nextVisit.getByRole("link", { name: "Care team messages" })).toHaveAttribute("href", "/patient/messages");
    await expect(nextVisit.getByRole("link", { name: /^(View appointments?|Book an appointment)$/ }))
      .toHaveAttribute("href", /\/patient\/appointments#(?:upcoming-visits|book-appointment)-heading$/);

    // Everyday care remains reachable from a single named section.
    const care = page.getByRole("region", { name: "Your care" });
    for (const label of [
      "Current medicines",
      "Lab Reports",
      "Upcoming visits",
      "Sharing permissions",
    ]) {
      await expect(care.getByRole("link", { name: new RegExp(label) })).toBeVisible();
    }

    // Interactive vitals chart & tab switcher
    const vitalsTablist = page.getByRole("tablist", { name: "Vital sign series" });
    await expect(vitalsTablist).toBeVisible();
    await expect(vitalsTablist.getByRole("tab", { name: /Systolic BP/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    const heartRateTab = vitalsTablist.getByRole("tab", { name: /Heart Rate/ });
    await vitalsTablist.getByRole("tab").first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(heartRateTab).toBeFocused();
    await expect(heartRateTab).toHaveAttribute("aria-selected", "true");

    const spo2Tab = vitalsTablist.getByRole("tab", { name: /SpO/ });
    await spo2Tab.click();
    await expect(spo2Tab).toHaveAttribute("aria-selected", "true");

    // 30D / 90D timeframe toggle
    const timeframeGroup = page.getByRole("group", { name: "Vital trend timeframe" });
    await expect(timeframeGroup).toBeVisible();

    for (const days of [7, 14, 30, 90]) {
      const option = timeframeGroup.getByRole("link", {name: days + "D"});
      await option.click();
      await expect(page).toHaveURL((url) => url.pathname === "/patient" && url.searchParams.get("days") === String(days));
      await expect(option).toHaveAttribute("aria-current", "page");
    }

    // Zero <title> elements inside SVG
    await expect(page.locator("svg title")).toHaveCount(0);
  });

  test("Health Card, Medical Timeline + FHIR export, Consents, Access History, Profile, and Security work cleanly", async ({
    page,
  }) => {
    // 1. /patient/card: WMH- App ID, SVG QR code, CNIC reveal toggle
    await page.goto("/patient/card");
    await expect(page.getByRole("heading", { name: "Health card" })).toBeVisible();

    const cardSection = page.locator('section[aria-label="Official Wumi Health digital wallet card"]');
    await expect(cardSection).toBeVisible();
    await expect(cardSection.getByText(/WMH-/)).toBeVisible();

    const qrSvg = cardSection.locator(
      'svg[role="img"][aria-label="Scannable Wumi Health patient card QR code"]',
    );
    await expect(qrSvg).toBeVisible();
    const qrPathD = await qrSvg.locator("path").getAttribute("d");
    expect(qrPathD && qrPathD.length > 20).toBe(true);
    await expect(page.locator("svg title")).toHaveCount(0);

    const revealBtn = cardSection.getByRole("button", { name: "Show full CNIC number" });
    if ((await revealBtn.count()) > 0) {
      await expect(revealBtn).toHaveAttribute("aria-pressed", "false");
      await revealBtn.click();
      const maskBtn = cardSection.getByRole("button", { name: "Hide CNIC number" });
      await expect(maskBtn).toBeVisible();
      // The decrypted number, never the stored wumi1.<tag>. envelope.
      await expect(cardSection.getByText(/^\d{5}-\d{7}-\d$/)).toBeVisible();
      await expect(cardSection.getByText(/wumi1\./)).toHaveCount(0);
      await expect(maskBtn).toHaveAttribute("aria-pressed", "true");
      await maskBtn.click();
      await expect(revealBtn).toBeVisible();
    } else {
      await expect(cardSection.getByText("Not linked")).toBeVisible();
    }

    // 2. /patient/records: Medical Timeline + FHIR R4 export endpoint returns HTTP 200 JSON
    await page.goto("/patient/records");
    await expect(page.getByRole("heading", { name: "My records" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Timeline" })).toBeVisible();
    await expect(page.locator('a[href="/api/patients/me/export"]')).toBeVisible();

    const exportResponse = await page.request.get("/api/patients/me/export");
    expect(exportResponse.status()).toBe(200);
    expect(exportResponse.headers()["content-type"] ?? "").toContain("json");
    const exportJson = await exportResponse.json();
    expect(exportJson).toBeTruthy();
    expect(typeof exportJson).toBe("object");

    // 3. /patient/consents
    await page.goto("/patient/consents");
    await expect(page.getByRole("heading", { name: "Record sharing" })).toBeVisible();

    // 4. /patient/access-history
    await page.goto("/patient/access-history");
    await expect(page.getByRole("heading", { name: "Who viewed my record" })).toBeVisible();

    // 5. /patient/profile
    await page.goto("/patient/profile");
    await expect(page.getByRole("heading", { name: "My profile" })).toBeVisible();

    // 6. /patient/security
    await page.goto("/patient/security");
    await expect(page.getByRole("heading", { name: "Account security" })).toBeVisible();
  });

  test("fail-closed staff isolation redirects patient away from / and /operations to /patient", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveURL((url) => url.pathname === "/patient");
    await expect(page.getByRole("heading", { name: "Your health overview" })).toBeVisible();

    await page.goto("/operations");
    await expect(page).toHaveURL((url) => url.pathname === "/patient");
    await expect(page.getByRole("heading", { name: "Your health overview" })).toBeVisible();
  });
});
