import assert from "node:assert/strict";
import test from "node:test";
import { formatDay, formatTimestamp } from "../src/lib/clinic-time.ts";

test("instants render in Pakistan wall time, plain dates pass through", () => {
  assert.equal(formatTimestamp("2026-12-07T23:59:10.5+00:00"), "2026-12-08 04:59");
  assert.equal(formatDay("2026-12-07T20:00:00Z"), "2026-12-08");
  assert.equal(formatDay("2026-12-07"), "2026-12-07");
  assert.equal(formatTimestamp(null), "—");
});
