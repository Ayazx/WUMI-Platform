import assert from "node:assert/strict";
import test from "node:test";
import { NoActiveFacilityError, selectFacility } from "../src/lib/facility-selection.ts";

const orgA = { organization_id: "aaaaaaaa-0000-4000-8000-000000000001", name: "Clinic A", role: "clinic_admin" };
const orgB = { organization_id: "bbbbbbbb-0000-4000-8000-000000000002", name: "Clinic B", role: "hospital_admin" };

test("two organizations: a cookie choice selects that org, not the first row", () => {
  const selected = selectFacility([orgA, orgB], orgB.organization_id);
  assert.equal(selected?.organization_id, orgB.organization_id);
  assert.equal(selected?.id, orgB.organization_id);
  assert.equal(selected?.name, "Clinic B");
});

test("forged or stale cookie cannot widen scope", () => {
  assert.equal(selectFacility([orgA, orgB], "ffffffff-0000-4000-8000-000000000000"), null);
  assert.equal(selectFacility([], orgA.organization_id), null);
});

test("revoked membership is absent from the live list and cannot be selected", () => {
  // The RPC list is the source of truth; a revoked org simply is not in it.
  const afterRevocation = [orgB];
  const selected = selectFacility(afterRevocation, orgA.organization_id);
  assert.equal(selected?.organization_id, orgB.organization_id);
});

test("zero or several unresolved organizations fail closed", () => {
  assert.equal(selectFacility([]), null);
  assert.equal(selectFacility([orgA, orgB]), null);
});

test("exactly one organization resolves without a cookie", () => {
  assert.equal(selectFacility([orgA])?.organization_id, orgA.organization_id);
});

test("refresh: a new valid choice takes effect on the next read", () => {
  assert.equal(selectFacility([orgA, orgB], orgA.organization_id)?.organization_id, orgA.organization_id);
  assert.equal(selectFacility([orgA, orgB], orgB.organization_id)?.organization_id, orgB.organization_id);
});

test("require failure is a named refusal, not an empty organization", () => {
  const error = new NoActiveFacilityError();
  assert.equal(error.code, "not_authorized");
  assert.match(error.message, /no active facility/);
});
