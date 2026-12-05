import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { certificateToday } from "../src/lib/certificate-validity";
import { signInPatient, signInStaff } from "./support/staff";

const DEV_PATIENT_PATH = "/patients/e0000000-0000-0000-0000-0000000000d1";
const PATIENT_RECORDS_PATH = "/patient/records";
const THEMES = ["dark", "light", "sky", "navy"] as const;

async function setTheme(page: Page, theme: (typeof THEMES)[number]): Promise<void> {
  await page.evaluate((t) => {
    document.documentElement.setAttribute("data-theme", t);
  }, theme);
}

async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          .filter((a) => {
            const timing = a.effect?.getComputedTiming();
            return (
              a.playState === "running" &&
              timing !== undefined &&
              Number.isFinite(timing.iterations) &&
              Number.isFinite(Number(timing.activeDuration))
            );
          })
          .map((a) => a.finished.catch(() => undefined)),
      ),
      new Promise<void>((resolve) => setTimeout(resolve, 1000)),
    ]),
  );
}

async function expectNoAxeViolationsAcrossThemes(page: Page, label: string): Promise<void> {
  await settleAnimations(page);
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await settleAnimations(page);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    const summary = results.violations.map((v) => `${v.id}: ${v.help}`);
    expect(summary, `axe violations on ${label} (${theme})`).toEqual([]);
  }
}

async function issueCertificate(doctor: Page, title: string, validFrom: string, summaryText: string, privateNote: string) {
  await doctor.getByRole("button", { name: "Issue certificate" }).click();
  const dialog = doctor.getByRole("dialog", { name: "Issue certificate" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Certificate type").selectOption("medical_fitness");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel(/Summary \/ attestation/).fill(summaryText);
  await dialog.getByLabel("Valid from").fill(validFrom);
  await dialog.getByLabel(/Private clinical notes/).fill(privateNote);
  await dialog.getByRole("button", { name: "Issue certificate" }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });

  const panel = doctor.getByRole("region", { name: "Medical certificates" });
  const issuedCard = panel.getByRole("article", { name: title, exact: true });
  await expect(issuedCard).toBeVisible({ timeout: 30_000 });

  const codeLocator = issuedCard.locator("code");
  await expect(codeLocator).toBeVisible();
  const code = ((await codeLocator.textContent()) ?? "").trim();
  expect(code).toMatch(/^WMC-[0-9A-HJKMNP-TV-Z]{8}$/);
  return code;
}

test.describe("Medical certificates", () => {
  test("doctor issues certificate; zero-PHI /verify confirms authenticity; patient sees QR on /patient/records", async ({
    page: doctor,
    browser,
    baseURL,
  }) => {
    // Three role sessions each scan the complete page under all four themes.
    test.setTimeout(300_000);
    const stamp = Date.now();
    const title = `E2E Medical fitness for work ${stamp}`;
    const summaryText = `Patient examined and found medically fit for work duties (${stamp}).`;
    const privateNote = `INTERNAL-CLINICAL-NOTE-${stamp}`;
    const today = certificateToday(new Date(stamp));
    const futureDate = certificateToday(new Date(stamp + 3 * 24 * 60 * 60 * 1000));

    // 1. Staff (doctor from auth setup): issue the certificate from the patient detail page.
    await doctor.goto(DEV_PATIENT_PATH);

    await doctor.getByRole("tab", { name: "Documents" }).click();
    const code = await issueCertificate(doctor, title, today, summaryText, privateNote);
    const upcomingTitle = `E2E Upcoming medical fitness ${stamp}`;
    const upcomingCode = await issueCertificate(doctor, upcomingTitle, futureDate, summaryText, privateNote);

    await expectNoAxeViolationsAcrossThemes(doctor, "clinic patient detail (certificates)");

    // 2. Clinic admin: verify the certificate on /verify?code=... and confirm zero PHI leakage.
    const verifierContext = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    const verifier = await verifierContext.newPage();
    await signInStaff(verifier, "clinic.admin@wumihealth.dev");

    await verifier.goto(`/verify?code=${encodeURIComponent(code)}`);
    await expect(
      verifier.getByRole("heading", { name: "Certificate valid" }),
    ).toBeVisible();
    await expect(verifier.getByText(code)).toBeVisible();
    await expect(verifier.getByText("Medical fitness")).toBeVisible();

    const verifyText = (await verifier.locator("main").textContent()) ?? "";
    expect(verifyText).not.toContain("Dev Patient");
    expect(verifyText).not.toContain(title);
    expect(verifyText).not.toContain(summaryText);
    expect(verifyText).not.toContain(privateNote);

    await expectNoAxeViolationsAcrossThemes(verifier, "zero-PHI certificate verifier");

    await verifier.goto(`/verify?code=${encodeURIComponent(upcomingCode)}`);
    await expect(verifier.getByRole("heading", { name: "Certificate not yet valid" })).toBeVisible();
    await expect(verifier.getByText(`Its validity begins on ${futureDate}.`, { exact: false })).toBeVisible();
    await expect(verifier.locator("main")).not.toContainText(privateNote);
    await expect(verifier.locator("main")).not.toContainText(upcomingTitle);

    // Verify unknown code reports Not found cleanly.
    await verifier.goto("/verify?code=WMC-00000000");
    await expect(
      verifier.getByRole("heading", { name: "Certificate not found" }),
    ).toBeVisible();

    await verifierContext.close();

    // 3. Patient: sees the certificate and pure-SVG QR code on /patient/records without private notes.
    const patientContext = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    const patient = await patientContext.newPage();
    await signInPatient(patient, "patient@wumihealth.dev");
    await patient.goto(PATIENT_RECORDS_PATH);

    await patient.getByRole("tab", { name: "Certificates" }).click();

    const wallet = patient.getByRole("region", { name: "Digital certificates" });
    await expect(wallet.getByRole("heading", { name: title })).toBeVisible();
    await expect(wallet.getByText(code, { exact: true })).toBeVisible();
    const upcomingCard = wallet.getByRole("listitem").filter({ has: patient.getByRole("heading", { name: upcomingTitle, exact: true }) });
    await expect(upcomingCard.getByText("Not yet valid", { exact: true })).toBeVisible();
    const qrImg = wallet.getByRole("img", { name: `Verification QR code for ${code}` });
    await expect(qrImg).toBeVisible();
    await expect(qrImg.locator("path")).toHaveCount(1);

    const patientText = (await patient.locator("main").textContent()) ?? "";
    expect(patientText).not.toContain(privateNote);

    await expectNoAxeViolationsAcrossThemes(patient, "patient records (certificates)");

    await patientContext.close();
  });
});
