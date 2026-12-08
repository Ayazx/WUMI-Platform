import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const mocks = {
  "@/lib/supabase/server":
    "export const createServerSupabase = () => globalThis.identityFixture;",
  "next/cache": "export function revalidatePath() {}",
  "next/navigation": "export function redirect(path) {throw new Error(path)}",
  react: "export const cache = fn => fn;",
};
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name === "@/lib/errors" || name === "@/lib/clinic-time") {
      return { url: new URL(`../src/lib/${name.slice(6)}.ts`, import.meta.url).href, shortCircuit: true };
    }
    if (
      /\/(?:profile\/actions|patient-data)\.ts$/.test(
        context.parentURL ?? "",
      ) &&
      Object.hasOwn(mocks, name)
    )
      return {
        url: "data:text/javascript," + encodeURIComponent(mocks[name]),
        shortCircuit: true,
      };
    return next(name, context);
  },
});
const { savePatientIdentity } =
  await import("../src/app/(patient)/patient/profile/actions.ts");
const { loadPatientProfile } =
  await import("../src/components/patient/patient-data.ts");
hooks.deregister();

test("identity changes preserve the full PostgreSQL timestamp version", async () => {
  const db = {
    rpc: async () => ({ data: { id: "patient" } }),
    from: () => query,
  };
  const query = {
    select: () => query,
    eq: () => query,
    is: () => query,
    order: () => query,
    limit: () => query,
    maybeSingle: () => ({
      data: { id: "patient", updated_at: "2026-12-01T00:00:00.987654+00:00" },
    }),
  };
  const { patient } = await loadPatientProfile(db, "account");
  assert.equal(
    patient.base_version,
    Date.parse("2026-12-01T00:00:00Z") * 1000 + 987654,
  );
});

test("only an unversioned identity form may retry an unavailable RPC signature", async () => {
  for (const [version, expectedCount, expectedRedirect] of [
    ["0", 2, /ok=identity/],
    ["1796083200987654", 1, /identity_version_unavailable/],
    ["invalid", 0, /err=conflict/],
  ]) {
    const calls = [];
    globalThis.identityFixture = {
      auth: { getUser: async () => ({ data: { user: { id: "account" } } }) },
      async rpc(name, args) {
        assert.equal(name, "api_save_patient_identity");
        calls.push(args);
        return {
          error: Object.hasOwn(args, "p_base_version")
            ? { code: "PGRST202", message: "signature unavailable" }
            : null,
        };
      },
    };
    const form = new FormData();
    form.set("baseVersion", version);
    await assert.rejects(savePatientIdentity(form), expectedRedirect);
    assert.equal(calls.length, expectedCount);
    if (calls.length) assert.equal(calls[0].p_base_version, Number(version));
    if (calls.length === 2)
      assert.equal(Object.hasOwn(calls[1], "p_base_version"), false);
  }
});
