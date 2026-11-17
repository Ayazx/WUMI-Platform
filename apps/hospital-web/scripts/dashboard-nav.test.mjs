import assert from "node:assert/strict";
import test from "node:test";
import {
  CAPABILITY_KEYS,
  readDashboardCapabilities,
  resolveOrganizationId,
  visibleLinks,
} from "../src/lib/dashboard-nav.ts";

const all = (value) => Object.fromEntries(CAPABILITY_KEYS.map((key) => [key, value]));
const facility = (organization_id, role = "clinic_admin") => ({
  organization_id,
  name: "Clinic",
  role,
});

test("all capabilities granted -> 13 links, no sub-route or receipt links", () => {
  const links = visibleLinks(all(true));
  assert.equal(links.length, 13);
  assert.ok(links.some((link) => link.key === "outbox"));
  assert.ok(links.some((link) => link.key === "sessions"));
  assert.ok(!links.some((link) => link.href.includes("receipt")));
  assert.ok(!links.some((link) => link.href.includes("[id]")));
});

test("all capabilities denied -> no links", () => {
  assert.deepEqual(visibleLinks(all(false)), []);
});

test("no capability set (no facility / RPC refused) -> no links", () => {
  assert.deepEqual(visibleLinks(null), []);
});

test("missing, unknown, or non-boolean keys fail closed", () => {
  const caps = { overview: true, outbox: 1, invented: true, sessions: "yes" };
  assert.deepEqual(
    visibleLinks(caps).map((link) => link.key),
    ["overview"],
  );
});

test("15 fixed keys, one per contract route", () => {
  assert.equal(CAPABILITY_KEYS.length, 15);
  assert.equal(new Set(CAPABILITY_KEYS).size, 15);
});

test("active org: one distinct organization resolves, even with two roles", () => {
  const id = "aa000000-0000-0000-0000-000000000001";
  assert.equal(resolveOrganizationId([facility(id), facility(id, "nurse")]), id);
});

test("active org: zero, several, or malformed rows fail closed", () => {
  assert.equal(resolveOrganizationId([]), null);
  assert.equal(
    resolveOrganizationId([
      facility("aa000000-0000-0000-0000-000000000001"),
      facility("aa000000-0000-0000-0000-000000000002"),
    ]),
    null,
  );
  assert.equal(resolveOrganizationId([{ organization_id: null, name: "x", role: "r" }]), null);
});

const fakeSupabase = (rpcResult) => ({ rpc: async () => rpcResult });

test("capability RPC: strict booleans under known keys only", async () => {
  const caps = await readDashboardCapabilities(
    fakeSupabase({ data: { overview: true, outbox: false, invented: true }, error: null }),
    "aa000000-0000-0000-0000-000000000001",
  );
  assert.equal(caps.overview, true);
  assert.equal(caps.outbox, false);
  assert.equal(caps.invented, undefined);
});

test("capability RPC: error, non-object, no org -> null", async () => {
  assert.equal(
    await readDashboardCapabilities(fakeSupabase({ data: null, error: new Error("denied") }), "org"),
    null,
  );
  assert.equal(await readDashboardCapabilities(fakeSupabase({ data: "no", error: null }), "org"), null);
  assert.equal(
    await readDashboardCapabilities(fakeSupabase({ data: all(true), error: null }), ""),
    null,
  );
});
