import assert from "node:assert/strict";
import test from "node:test";
import { sessionGate, sessionCheck, authCookieOptions } from "../src/lib/auth/session.ts";
import { belongsToAuthProject } from "../src/lib/auth/signout.ts";
import { publicErrorCode, refusal, refusalHttpStatus } from "../src/lib/errors.ts";
import { openSelection, sealSelection } from "../src/lib/selection-cookie.ts";
import { csvRow } from "../src/lib/csv-cell.ts";
import { staffExportFormat, isFhirBundle } from "../src/lib/record-export.ts";
import { isDemoTotpEnabled } from "../src/lib/demo-totp.ts";
import { workstationRetryPath } from "../src/lib/workstation-retry.ts";

function sessionFixture({ user = "user", sub = "user", factors = [], aal = "aal1", error = null, token = "fixture", meta } = {}) {
  return { auth: {
    getSession: async () => ({ data: { session: token ? { access_token: token } : null }, error: null }),
    getUser: async input => {
      assert.equal(input, token);
      return { data: { user: { id: user, factors } }, error };
    },
    getClaims: async input => {
      assert.equal(input, token);
      return { data: { claims: { sub, aal, app_metadata: meta } }, error: null };
    },
  }};
}

test("protected reads and writes require matching verified identity and live enrollment", async () => {
  const factors = [{ status: "verified" }];
  assert.equal(await sessionGate(sessionFixture({token: null})), "signed_out");
  assert.equal(await sessionGate(sessionFixture({sub: "different"})), "signed_out");
  assert.equal(await sessionGate(sessionFixture({error: {status: 401}})), "signed_out");
  assert.equal(await sessionGate(sessionFixture({error: {status: 502}})), "unavailable");
  assert.equal(await sessionGate(sessionFixture({factors})), "mfa");
  assert.equal(await sessionGate(sessionFixture({factors, aal: "aal2"})), "allowed");
  assert.equal(await sessionGate(sessionFixture({factors: [{status: "unverified"}]})), "allowed");
  assert.equal(await sessionGate({ auth: { getSession: () => Promise.reject(new Error("offline")) } }), "unavailable");
  // D22: active staff without a verified authenticator must enrol; patients, pending staff and
  // tokens without a role claim keep today's behaviour, and sessionGate itself never says "enroll".
  const doctor = { role: "doctor", status: "active" };
  assert.equal(await sessionCheck(sessionFixture({ meta: doctor })), "enroll");
  assert.equal(await sessionGate(sessionFixture({ meta: doctor })), "allowed");
  assert.equal(await sessionCheck(sessionFixture({ meta: doctor, factors, aal: "aal2" })), "allowed");
  assert.equal(await sessionCheck(sessionFixture({ meta: doctor, factors })), "mfa");
  assert.equal(await sessionCheck(sessionFixture({ meta: { role: "patient", status: "active" } })), "allowed");
  assert.equal(await sessionCheck(sessionFixture({ meta: { role: "doctor", status: "pending" } })), "allowed");
  assert.equal(await sessionCheck(sessionFixture()), "allowed");
});

test("browser cookies and retry destinations preserve only supported navigation", () => {
  assert.equal(authCookieOptions().httpOnly, true);
  assert.equal(authCookieOptions().sameSite, "lax");
  assert.equal(workstationRetryPath("/lab/sample"), "/lab/sample");
  for (const path of ["/api/patients/me/export", "/queue?q=private", "//elsewhere.invalid", "/login/mfa", "/visits/a?data=b"]) {
    assert.equal(workstationRetryPath(path), "/");
  }
  const url = "https://fixture.example";
  assert.equal(belongsToAuthProject("sb-fixture-auth-token.12", url), true);
  assert.equal(belongsToAuthProject("sb-fixture-auth-token-flow-a1-code-verifier", url), true);
  assert.equal(belongsToAuthProject("sb-other-auth-token", url), false);
  assert.equal(belongsToAuthProject("sb-fixture-auth-token-other", url), false);
});

test("schedule selection expires and is bound to actor, facility, and intact ciphertext", () => {
  const value = sealSelection("synthetic-card", "patient", "actor", "facility", 10);
  assert.deepEqual(openSelection(value, "actor", "facility", 11), { selector: "synthetic-card", patientId: "patient" });
  assert.equal(openSelection(value, "actor", "different", 11), null);
  assert.equal(openSelection(value, "different", "facility", 11), null);
  assert.equal(openSelection(value, "actor", "facility", 10 + 30 * 60_000), null);
  assert.equal(openSelection("0" + value.slice(2), "actor", "facility", 11), null);
});

test("user-facing errors expose only supported public codes", () => {
  for (const message of ["details with a synthetic private field", "toString", "__proto__"]) {
    assert.equal(publicErrorCode(message), "request_failed");
    assert.equal(refusalHttpStatus(message), 500);
    assert.ok(!refusal(message).includes(message));
  }
  assert.equal(publicErrorCode("fetch failed with synthetic endpoint"), "network_unavailable");
  assert.equal(refusalHttpStatus("not_authorized"), 403);
  assert.equal(refusalHttpStatus("network_unavailable"), 503);
});

test("exports choose explicit FHIR scope across facilities and require patient data", () => {
  assert.equal(staffExportFormat("a", [{ organization_id: "a" }, { organization_id: "a" }]), "record");
  assert.equal(staffExportFormat("a", [{ organization_id: "a" }, { organization_id: "b" }]), "fhir");
  assert.equal(staffExportFormat("b", [{ organization_id: "a" }]), null);
  assert.equal(isFhirBundle({resourceType: "Bundle", entry: []}), false);
  assert.equal(isFhirBundle({resourceType: "Bundle", entry: [{resource: {resourceType: "Patient"}}]}), true);
  assert.equal(csvRow(["record", 0, -3, "-1.20", "a,b", 'a"b']), 'record,0,-3,-1.20,"a,b","a""b"');
  assert.equal(csvRow(["=text", " +text", "@sample", "-text"]), "'=text,' +text,'@sample,'-text");
});

test("seeded demo tools require explicit opt-in in every build mode", () => {
  const original = process.env.WUMI_DEMO_MODE;
  try {
    delete process.env.WUMI_DEMO_MODE;
    assert.equal(isDemoTotpEnabled(), false);
    process.env.WUMI_DEMO_MODE = "false";
    assert.equal(isDemoTotpEnabled(), false);
    process.env.WUMI_DEMO_MODE = "true";
    assert.equal(isDemoTotpEnabled(), true);
  } finally {
    if (original === undefined) delete process.env.WUMI_DEMO_MODE;
    else process.env.WUMI_DEMO_MODE = original;
  }
});

test("an emergency grant submits fresh proof with the chosen facility and requires confirmed success", async () => {
  const { requestEmergencyGrant } = await import("../src/lib/emergency-grant.ts");
  const calls = [];
  const client = { rpc: async (name, args) => { calls.push({name, args}); return {data: "grant", error: null}; } };
  assert.equal((await requestEmergencyGrant(client, "p", undefined, "reason", "other", "fixture")).error, "facility_not_available");
  assert.equal((await requestEmergencyGrant(client, "p", "f", "reason", "other", "")).error, "reauth_required");
  assert.equal(calls.length, 0);
  assert.equal((await requestEmergencyGrant(client, "p", "f", "reason", "other", "fixture")).error, null);
  assert.deepEqual(calls, [{name: "api_break_glass_access", args: {p_patient_id: "p", p_organization_id: "f", p_reason: "reason", p_reason_code: "other", p_stepup_password: "fixture"}}]);
  assert.equal((await requestEmergencyGrant({rpc: async () => ({data: null, error: null})}, "p", "f", "reason", "other", "fixture")).error, "reauth_required");
});
