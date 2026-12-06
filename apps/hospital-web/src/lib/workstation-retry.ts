// Restore a user-facing page after an outage without forwarding sensitive query values.
const staffPages = new Set([
  "/", "/dashboard", "/queue", "/schedule", "/schedule/dental", "/worklist", "/reception", "/reception/register",
  "/lab", "/pharmacy", "/billing", "/rails", "/platform", "/operations", "/staff",
  "/sessions", "/outbox", "/verify", "/merge", "/onboarding/register-organization",
]);
const patientPage = /^\/patient(?:\/(?:appointments|records|reports|medications|consents|card|family|profile|billing|messages|security|access-history))?$/;
const onlineDentalPage = /^\/patient\/appointments\/self-service\/[a-f0-9-]{36}\/(book|move|cancel)$/i;
// Wave 13: return to a directory booking or to practice setup after signing in (contract §5).
const directoryReturn = /^\/patient\/book\/[a-z0-9]+(?:-[a-z0-9]+)*$|^\/practice\/setup$/;
// Wave 13 (T1 request): a session that expires mid-onboarding returns to the same step.
const welcomePage = /^\/patient\/welcome(?:\/(?:question|find|confirm|code|lost|otp|desk|setup|identity|intake|waiting))?$/;
const detailPage = /^\/(?:lab|billing|patients|staff|visits)\/[a-zA-Z0-9_-]+$/;
const receiptPage = /^\/billing\/[a-zA-Z0-9_-]+\/receipt$/;
export function workstationRetryPath(path: unknown): string {
  if (typeof path !== "string") return "/";
  return staffPages.has(path) || patientPage.test(path) || onlineDentalPage.test(path) || directoryReturn.test(path) || welcomePage.test(path) || detailPage.test(path) || receiptPage.test(path)
    ? path
    : "/";
}
