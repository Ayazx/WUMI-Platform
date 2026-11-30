import { test } from "node:test";
import assert from "node:assert/strict";
import { formatMoney } from "../src/lib/money.mjs";

test("billing list and receipt share a two-decimal money format", () => {
  assert.equal(formatMoney(12345.5, "PKR"), "PKR 12,345.50");
  assert.equal(formatMoney(0, "PKR"), "PKR 0.00");
  assert.equal(formatMoney("7.1", "USD"), "USD 7.10");
});

test("non-finite amounts never render as NaN or a fabricated number", () => {
  assert.equal(formatMoney(Number.NaN, "PKR"), "PKR —");
  assert.equal(formatMoney(undefined, "PKR"), "PKR —");
});
