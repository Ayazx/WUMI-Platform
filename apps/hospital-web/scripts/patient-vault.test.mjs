import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const modules = {
  "@/lib/supabase/server":
    "export const createServerSupabase = () => globalThis.vaultFixture;",
  "next/cache": "export function revalidatePath() {}",
  "next/navigation": "export function redirect() {}",
};
const hook = registerHooks({
  resolve(name, context, next) {
    if (
      context.parentURL?.endsWith("/vault-actions.ts") &&
      Object.hasOwn(modules, name)
    ) {
      return {
        url: "data:text/javascript," + encodeURIComponent(modules[name]),
        shortCircuit: true,
      };
    }
    return next(name, context);
  },
});
const { managePatientVault } =
  await import("../src/app/(patient)/patient/consents/vault-actions.ts");
hook.deregister();

function fixture({
  user = { id: "account" },
  owner = { id: "patient" },
  responses = {},
} = {}) {
  const calls = [];
  globalThis.vaultFixture = {
    auth: { getUser: async () => ({ data: { user } }) },
    from(table) {
      assert.equal(table, "patients");
      const query = {
        select() {
          return query;
        },
        eq(col, id) {
          assert.equal(col, "user_id");
          assert.equal(id, user.id);
          return query;
        },
        is(col, value) {
          assert.equal(col, "merged_into");
          assert.equal(value, null);
          return query;
        },
        limit() {
          return query;
        },
        maybeSingle() {
          return { data: owner, error: null };
        },
      };
      return query;
    },
    async rpc(name, args) {
      calls.push([name, args]);
      return responses[name] ?? { data: null, error: null };
    },
  };
  return calls;
}

function submit(fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return managePatientVault(null, form);
}

test("vault setup rejects malformed or mismatched PINs and requires an owned record", async () => {
  const calls = fixture();
  for (const input of [
    { pin: "1234", confirmPin: "1234" },
    { pin: "123456", confirmPin: "123457" },
  ]) {
    assert.equal((await submit({ intent: "create", ...input })).ok, false);
  }
  assert.equal(calls.length, 0);
  for (const options of [{ user: null }, { owner: null }]) {
    const calls = fixture(options);
    assert.equal(
      (await submit({ intent: "create", pin: "123456", confirmPin: "123456" }))
        .ok,
      false,
    );
    assert.equal(calls.length, 0);
  }
});

test("setup, change and recovery call the proof-aware PIN contract", async () => {
  for (const [intent, fields, current, password] of [
    ["create", {}, null, null],
    ["change", { currentPin: "234567" }, "234567", null],
    ["recover", { password: "synthetic-input" }, null, "synthetic-input"],
  ]) {
    const calls = fixture();
    const result = await submit({
      intent,
      pin: "012345",
      confirmPin: "012345",
      ...fields,
    });
    assert.equal(result.ok, true);
    assert.deepEqual(calls, [
      [
        "api_set_vault_pin",
        {
          p_pin: "012345",
          p_current_pin: current,
          p_account_password: password,
        },
      ],
    ]);
    assert.ok(!JSON.stringify(result).includes("012345"));
  }
});

test("an incorrect, locked, or unavailable PIN check cannot mint a grant", async () => {
  for (const response of [
    { data: false },
    { data: null },
    { error: { message: "pin_locked" } },
    { error: { message: "synthetic sensitive diagnostic" } },
  ]) {
    const calls = fixture({ responses: { api_verify_vault_pin: response } });
    const result = await submit({ intent: "unlock", pin: "123456" });
    assert.equal(result.ok, false);
    assert.deepEqual(
      calls.map(([name]) => name),
      ["api_verify_vault_pin"],
    );
    assert.ok(!result.message.includes("synthetic sensitive diagnostic"));
  }
});

test("unlock requires the PIN-verified grant and locking invalidates the active window", async () => {
  const grant = { grant_id: "grant", expires_at: "2026-12-06T09:05:00Z" };
  for (const [payload, expected] of [
    [null, false],
    [grant, true],
  ]) {
    const calls = fixture({
      responses: {
        api_verify_vault_pin: { data: true },
        api_vault_unlock: { data: payload },
      },
    });
    assert.equal(
      (await submit({ intent: "unlock", pin: "123456" })).ok,
      expected,
    );
    assert.deepEqual(calls, [
      ["api_verify_vault_pin", { p_pin: "123456" }],
      ["api_vault_unlock", { p_pin: "123456", p_method: "pin" }],
    ]);
  }
  const calls = fixture();
  assert.equal((await submit({ intent: "lock" })).ok, true);
  assert.deepEqual(
    calls.map(([name]) => name),
    ["api_vault_lock"],
  );
});
