// Restore a user-facing page after an outage without forwarding sensitive query values.
const staffPages = new Set([
  "/", "/dashboard", "/queue", "/schedule", "/worklist", "/reception", "/reception/register",
  "/lab", "/pharmacy", "/billing", "/rails", "/platform", "/operations", "/staff",
  "/sessions", "/outbox", "/verify", "/merge", "/onboarding/register-organization",
]);
const patientPage = /^\/patient(?:\/(?:appointments|records|reports|medications|consents|card|family|profile|billing|messages|security|access-history))?$/;
const detailPage = /^\/(?:lab|billing|patients|staff|visits)\/[a-zA-Z0-9_-]+$/;
const receiptPage = /^\/billing\/[a-zA-Z0-9_-]+\/receipt$/;
export function workstationRetryPath(path: unknown): string {
  if (typeof path !== "string") return "/";
  return staffPages.has(path) || patientPage.test(path) || detailPage.test(path) || receiptPage.test(path)
    ? path
    : "/";
}
