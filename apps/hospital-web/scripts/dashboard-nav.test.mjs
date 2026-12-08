import assert from "node:assert/strict";
import test from "node:test";
import {
  CAPABILITY_KEYS,
  createCapabilityCache,
  readDashboardCapabilities,
  resolveOrganizationId,
  visibleLinks,
  workstationDestinations,
} from "../src/lib/dashboard-nav.ts";

const all = (value) => Object.fromEntries(CAPABILITY_KEYS.map((key) => [key, value]));
const facility = (organization_id, role = "clinic_admin") => ({
  organization_id,
  name: "Clinic",
  role,
});

test("all capabilities granted -> 15 links (including Analytics), no sub-route or receipt links", () => {
  const links = visibleLinks(all(true));
  assert.equal(links.length, 15);
  assert.equal(links[0]?.key, "overview");
  assert.equal(links[1]?.key, "analytics");
  assert.equal(links[1]?.href, "/dashboard");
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
    ["overview", "analytics"],
  );
  assert.deepEqual(
    visibleLinks({ outbox: 1, invented: true, sessions: "yes" }).map((link) => link.key),
    [],
  );
  assert.deepEqual(
    visibleLinks({ sessions: true }).map((link) => link.key),
    ["sessions"],
  );
});

test("16 fixed keys, one per contract route", () => {
  assert.equal(CAPABILITY_KEYS.length, 16);
  assert.equal(new Set(CAPABILITY_KEYS).size, 16);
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

test("G-18 capability cache: repeated reads for same (userId, orgId) within TTL hit cache once", async () => {
  let calls = 0;
  let clock = 1_000;
  const cache = createCapabilityCache({ ttlMs: 20_000, maxEntries: 500, now: () => clock });
  const supabase = {
    rpc: async () => {
      calls += 1;
      return { data: { overview: true, billing: true }, error: null };
    },
  };

  const first = await readDashboardCapabilities(supabase, "org-1", { userId: "user-1", cache });
  clock += 5_000;
  const second = await readDashboardCapabilities(supabase, "org-1", { userId: "user-1", cache });
  clock += 14_999;
  const third = await readDashboardCapabilities(supabase, "org-1", { userId: "user-1", cache });

  assert.equal(calls, 1);
  assert.equal(first?.overview, true);
  assert.equal(first?.billing, true);
  assert.deepEqual(second, first);
  assert.deepEqual(third, first);

  // Past TTL: cache expires and re-fetches from RPC.
  clock += 1;
  await readDashboardCapabilities(supabase, "org-1", { userId: "user-1", cache });
  assert.equal(calls, 2);
});

test("G-18 capability cache: different orgId or userId never shares cache", async () => {
  let calls = 0;
  const cache = createCapabilityCache({ ttlMs: 20_000, maxEntries: 500 });
  const makeSupabase = (grants) => ({
    rpc: async () => {
      calls += 1;
      return { data: grants, error: null };
    },
  });

  const u1OrgA = await readDashboardCapabilities(
    makeSupabase({ overview: true, billing: true }),
    "org-a",
    { userId: "user-1", cache },
  );
  const u1OrgB = await readDashboardCapabilities(
    makeSupabase({ overview: true, billing: false, lab: true }),
    "org-b",
    { userId: "user-1", cache },
  );
  const u2OrgA = await readDashboardCapabilities(
    makeSupabase({ overview: true, billing: false, pharmacy: true }),
    "org-a",
    { userId: "user-2", cache },
  );

  assert.equal(calls, 3);
  assert.equal(u1OrgA?.billing, true);
  assert.equal(u1OrgB?.billing, false);
  assert.equal(u1OrgB?.lab, true);
  assert.equal(u2OrgA?.billing, false);
  assert.equal(u2OrgA?.pharmacy, true);
});

test("G-18 capability cache: RPC error or null is NEVER cached (fail-closed)", async () => {
  let calls = 0;
  const cache = createCapabilityCache({ ttlMs: 20_000, maxEntries: 500 });

  const failing = {
    rpc: async () => {
      calls += 1;
      return { data: null, error: new Error("rate_limited") };
    },
  };
  const nullData = {
    rpc: async () => {
      calls += 1;
      return { data: null, error: null };
    },
  };
  const recovered = {
    rpc: async () => {
      calls += 1;
      return { data: { overview: true, queue: true }, error: null };
    },
  };

  assert.equal(
    await readDashboardCapabilities(failing, "org-1", { userId: "user-1", cache }),
    null,
  );
  assert.equal(cache.size, 0);

  assert.equal(
    await readDashboardCapabilities(nullData, "org-1", { userId: "user-1", cache }),
    null,
  );
  assert.equal(cache.size, 0);

  const ok = await readDashboardCapabilities(recovered, "org-1", { userId: "user-1", cache });
  assert.equal(ok?.overview, true);
  assert.equal(ok?.queue, true);
  assert.equal(calls, 3);
  assert.equal(cache.size, 1);
});

test("G-18 capability cache: bounded maxEntries evicts oldest and missing userId bypasses cache", async () => {
  const cache = createCapabilityCache({ ttlMs: 20_000, maxEntries: 2 });
  let calls = 0;
  const supabase = {
    rpc: async () => {
      calls += 1;
      return { data: { overview: true }, error: null };
    },
  };

  await readDashboardCapabilities(supabase, "org-1", { userId: "u1", cache });
  await readDashboardCapabilities(supabase, "org-2", { userId: "u1", cache });
  await readDashboardCapabilities(supabase, "org-3", { userId: "u1", cache });
  assert.equal(cache.size, 2);
  assert.equal(cache.get("u1", "org-1"), undefined);
  assert.ok(cache.get("u1", "org-2"));
  assert.ok(cache.get("u1", "org-3"));

  // Missing userId must bypass cache (fail-closed, never shares across unknown callers).
  await readDashboardCapabilities(supabase, "org-2", { userId: null, cache });
  await readDashboardCapabilities(supabase, "org-2", { userId: "", cache });
  assert.equal(calls, 5);
});


test("workstation and search share the same capability-filtered destinations", () => {
  const ordinary = workstationDestinations({ lab: true }, [facility("clinic", "lab_technician")]);
  assert.equal(ordinary.find((item) => item.key === "lab").label, "Lab orders");
  assert.ok(ordinary.some((item) => item.key === "analytics"));
  assert.ok(!ordinary.some((item) => ["pharmacy", "billing", "platform"].includes(item.key)));
  assert.equal(ordinary.find((item) => item.key === "staff").label, "Accept staff invitation");
  const administrator = workstationDestinations(null, [facility("clinic", "super_admin")]);
  assert.ok(administrator.some((item) => item.key === "platform"));
  assert.equal(administrator.find((item) => item.key === "staff").label, "Staff & invitations");
  // lab_admin holds staff.manage (migration 315), and a solo owner's grant shows as the operations capability.
  const labDirector = workstationDestinations({ lab: true }, [facility("lab", "lab_admin")]);
  assert.equal(labDirector.find((item) => item.key === "staff").label, "Staff & invitations");
  const soloOwner = workstationDestinations({ operations: true }, [facility("dental", "doctor")]);
  assert.equal(soloOwner.find((item) => item.key === "staff").label, "Staff & invitations");
});

test("wave 13 destinations follow capability and role", () => {
  const keys = (items) => items.map((item) => item.key);
  const desk = keys(workstationDestinations({ reception: true }, [facility("clinic", "receptionist")]));
  assert.ok(desk.includes("reception-intake") && desk.includes("reception-claims"));
  assert.ok(!desk.some((k) => ["lab-menu", "lab-bookings", "public-profile", "practitioner-verifications"].includes(k)));
  const lab = keys(workstationDestinations({ lab: true }, [facility("lab", "lab_technician")]));
  assert.ok(lab.includes("lab-menu") && lab.includes("lab-bookings") && !lab.includes("reception-intake"));
  const admin = workstationDestinations(null, [facility("clinic", "clinic_admin")]);
  assert.equal(admin.find((item) => item.key === "public-profile").href, "/settings/public-profile");
  assert.ok(!keys(admin).includes("feature-flags"));
  const platform = workstationDestinations(null, [facility("clinic", "super_admin")]);
  assert.deepEqual(
    platform.filter((item) => item.href.startsWith("/platform/")).map((item) => item.href),
    ["/platform/practitioner-verifications", "/platform/directory-moderation", "/platform/feature-flags"],
  );
  assert.equal(new Set(keys(platform)).size, platform.length);
});
