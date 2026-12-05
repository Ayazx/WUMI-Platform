import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
const modules = {
  "@/lib/supabase/server":
    "export const createServerSupabase = () => globalThis.approvalFixture;",
  "next/cache": "export function revalidatePath() {}",
  "next/navigation": "export function redirect(path) {throw new Error(path)}",
};
const hook = registerHooks({
  resolve(name, c, next) {
    if (name === "@/lib/errors") {
      return { url: new URL("../src/lib/errors.ts", import.meta.url).href, shortCircuit: true };
    }
    if (
      c.parentURL?.endsWith("/patient/consents/actions.ts") &&
      Object.hasOwn(modules, name)
    )
      return {
        url: "data:text/javascript," + encodeURIComponent(modules[name]),
        shortCircuit: true,
      };
    return next(name, c);
  },
});
const { approveConsentRequest } =
  await import("../src/app/(patient)/patient/consents/actions.ts");
hook.deregister();

test("approval only activates edited terms after the proposed row confirms both restrictions", async () => {
  for (const mode of ["original", "unsupported", "different", "saved"]) {
    const calls = [];
    let expiry;
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: () => ({
        data: {
          access_level: mode === "different" ? "read_write" : "read_only",
          expires_at: expiry,
        },
      }),
    };
    globalThis.approvalFixture = {
      auth: { getUser: async () => ({ data: { user: { id: "patient" } } }) },
      from: () => query,
      async rpc(name, args) {
        calls.push(name);
        if (name === "api_update_consent_scope") {
          expiry = args.p_expires_at;
          return {
            error: mode === "unsupported" ? { message: "denied" } : null,
          };
        }
        return { error: null };
      },
    };
    const form = new FormData();
    form.set("consentId", "request");
    if (mode === "original") form.set("approval", "requested");
    else {
      form.set("accessLevel", "read_only");
      form.set("expiryDays", "7");
    }
    const success = mode === "original" || mode === "saved";
    await assert.rejects(
      approveConsentRequest(form),
      success ? /ok=approved/ : /pending_scope_unavailable/,
    );
    assert.equal(calls.includes("api_approve_consent_request"), success);
    assert.equal(
      calls[0],
      mode === "original"
        ? "api_approve_consent_request"
        : "api_update_consent_scope",
    );
  }
});
