import test from "node:test";
import assert from "node:assert/strict";
import { canEditSavedResult, isLabObservationList, resolveOrderReport, savedRange, savedResultValue } from "../src/lib/lab-report.ts";

const order = { id: "order", patient_app_id: "SAMPLE", status: "active" };

test("a current detail response resolves the report or explicit null without a history read", async () => {
  const client = { rpc: () => assert.fail("unexpected history read") };
  assert.deepEqual(await resolveOrderReport(client, { ...order, diagnostic_report_id: null }, order.id), { id: "", final: false, error: null });
  assert.deepEqual(await resolveOrderReport(client, { ...order, diagnostic_report_id: "report" }, order.id), { id: "report", final: false, error: null });
  assert.ok((await resolveOrderReport(client, { ...order, status: "completed", diagnostic_report_id: null }, order.id)).error);
});

test("legacy report lookup pages until both the patient and order match", async () => {
  const rows = Array.from({ length: 50 }, (_, i) => ({ id: String(i), patient_app_id: "SAMPLE", service_request_id: "other", status: "registered" }));
  rows[0] = { id: "wrong-patient", patient_app_id: "SAMPLE-OTHER", service_request_id: order.id, status: "final" };
  const offsets = [];
  const client = { async rpc(name, args) {
    assert.equal(name, "api_get_lab_results");
    assert.equal(args.p_search, order.patient_app_id);
    offsets.push(args.p_offset);
    return { data: args.p_offset ? [{ id: "exact", patient_app_id: order.patient_app_id, service_request_id: order.id, status: "corrected" }] : rows };
  } };
  assert.deepEqual(await resolveOrderReport(client, order, order.id), { id: "exact", final: true, error: null });
  assert.deepEqual(offsets, [0,50]);
});

test("failed, malformed and repeating pages fail closed", async () => {
  const page = Array.from({ length: 50 }, (_, i) => ({ id: String(i), patient_app_id: "SAMPLE", service_request_id: "other", status: "registered" }));
  for (const response of [{ error: { message: "not_authorized" } }, { data: null }, { data: [{}] }, { data: page }]) {
    assert.ok((await resolveOrderReport({ rpc: async () => response }, order, order.id)).error);
  }
});

test("saved results preserve zero, false, qualitative codes, free text and one-sided ranges", () => {
  assert.equal(savedResultValue({ value_integer: 0 }), "0");
  assert.equal(savedResultValue({ value_boolean: false }), "False");
  assert.equal(savedResultValue({ value_string: "No growth" }), "No growth");
  assert.equal(savedResultValue({ value_codeable_code: "POS" }), "POS");
  assert.equal(savedRange({ range_low: 0, range_high: null, range_unit: "mg/L" }), "≥ 0 mg/L");
  assert.equal(savedRange({ range_high: 0 }), "≤ 0");
  assert.equal(isLabObservationList([{ code: null, code_display: "Visual inspection", value_string: "Clear" }]), true);
  assert.equal(isLabObservationList([null]), false);
  assert.equal(isLabObservationList([{ code: "MISSING" }]), false);
  assert.equal(canEditSavedResult({value_type:"codeable",value_codeable_code:"P"}, "coded"), true);
  assert.equal(canEditSavedResult({ value_quantity: 0 }, "quantity"), true);
  assert.equal(canEditSavedResult({ value_integer: 0 }, "quantity"), false);
  assert.equal(canEditSavedResult({ value_boolean: false }, "quantity"), false);
  assert.equal(canEditSavedResult({ value_quantity: 8, interpretation_overridden: true }, "quantity"), false);
});

test("the report projection verifies the order scope and preserves narrative or attachment values", async () => {
  const { readLabReportContent, isReleasedLabReport } = await import("../src/lib/lab-report.ts");
  const projection = {
    id: "report",
    service_request_id: "order",
    status: "corrected",
    issued_at: null,
    collected_at: null,
    specimen_type: null,
    conclusion: "Visible conclusion",
    attachments: [{ id: "file", title: "Lab report", mime: "application/pdf" }],
    observations: [],
  };
  const client = { rpc: async (name, params) => {
    assert.equal(name, "api_get_lab_report_content");
    assert.deepEqual(params, { p_diagnostic_report_id: "report" });
    return { data: projection, error: null };
  } };
  const { content, error } = await readLabReportContent(client, "report", "order");
  assert.equal(error, null);
  assert.equal(content.conclusion, "Visible conclusion");
  assert.equal(content.attachments[0].id, "file");
  assert.equal(isReleasedLabReport(content.status), true);
  assert.equal(isReleasedLabReport("preliminary"), false);
  const foreign = await readLabReportContent(client, "report", "different-order");
  assert.equal(foreign.content, null);
  assert.equal(foreign.error, "report_data_unavailable");
});
