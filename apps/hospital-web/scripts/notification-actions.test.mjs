import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const mockModules = {
  "@/lib/supabase/server": "export const createServerSupabase = () => globalThis.ackFixture.supabase;",
  "@/lib/facility-context": "export const selectedFacility = () => globalThis.ackFixture.facility; export const readFacilities = async () => globalThis.ackFixture.facilities ?? [];",
  "next/cache": "export function revalidatePath() {}",
  react: "export const cache = (fn) => fn;",
};

const hooks = registerHooks({
  resolve(name, context, next) {
    if (/\/(?:notification-actions|report-alerts)\.ts$/.test(context.parentURL ?? "")) {
      if (name === "./report-alerts") return next("./report-alerts.ts", context);
      if (Object.hasOwn(mockModules, name)) {
        return { url: "data:text/javascript," + encodeURIComponent(mockModules[name]), shortCircuit: true };
      }
    }
    return next(name, context);
  },
});
const { acknowledgeNotificationAction, acknowledgeReportAlerts, readReportAlertStatus } =
  await import("../src/lib/notification-actions.ts");
hooks.deregister();

const ownNotification = { id: "notice", resource_id: "report", kind: "result_critical" };
const pendingAlert = { alert_id: "alert", diagnostic_report_id: "report" };

function fixture({ notification = ownNotification, facility = { id: "clinic" }, alerts = [pendingAlert], confirmed = [], mutation = { data: null, error: null }, persist = false, readError = null, readResult = { marked: true, id: "notice" } } = {}) {
  const calls = [];
  let pending = [...alerts];
  const history = [...confirmed];
  globalThis.ackFixture = {
    facility,
    supabase: {
      async rpc(name, args) {
        calls.push(name);
        if (name === "api_list_my_notifications") return { data: notification ? [notification] : [] };
        if (name === "api_mark_notification_read") return { data: readResult, error: readError };
        assert.equal(args.p_organization_id, facility.id);
        if (name === "api_list_critical_results") {
          const items = args.p_status === "pending" ? pending : args.p_status === "all" ? [...pending, ...history] : [];
          return { data: { items: items.slice(0, args.p_limit) } };
        }
        assert.equal(name, "api_acknowledge_critical_result");
        assert.ok(pending.some((row) => row.alert_id === args.p_alert_id));
        if (persist) {
          const saved = pending.find((row) => row.alert_id === args.p_alert_id);
          history.push({ ...saved, status: "acknowledged" });
          pending = pending.filter((row) => row !== saved);
        }
        return mutation;
      },
    },
  };
  return calls;
}

test("a recipient's critical result must be acknowledged before its notification is marked read", async () => {
  const calls = fixture({ persist: true });
  assert.equal(await readReportAlertStatus("report"), "pending");
  const result = await acknowledgeNotificationAction({ id: "notice", kind: "ordinary", resourceId: "wrong-report" });
  assert.equal(result.ok, true);
  assert.ok(calls.indexOf("api_acknowledge_critical_result") < calls.indexOf("api_mark_notification_read"));
  assert.equal(await readReportAlertStatus("report"), "acknowledged");
});

test("the database receipt confirms a write and a concurrent acknowledged replay by alert ID", async () => {
  const receipt = { acknowledged: true, alert_id: "alert", acknowledged_at: "2026-07-05T10:00:00Z" };
  for (const fields of [{ already_acknowledged: false, diagnostic_report_id: "report" }, { already_acknowledged: true }]) {
    const calls = fixture({ persist: true, mutation: { data: { ...receipt, ...fields } } });
    assert.equal((await acknowledgeNotificationAction({ id: "notice" })).ok, true);
    assert.equal(calls.filter((name) => name === "api_list_critical_results").length, 1);
    assert.equal(await readReportAlertStatus("report"), "acknowledged");
  }
});

test("a mismatched receipt cannot mark a notification without a confirmed stored acknowledgement", async () => {
  const calls = fixture({ mutation: { data: {
    acknowledged: true, alert_id: "another-alert", diagnostic_report_id: "report", acknowledged_at: "2026-07-05T10:00:00Z",
  } } });
  assert.equal((await acknowledgeNotificationAction({ id: "notice" })).ok, false);
  assert.ok(!calls.includes("api_mark_notification_read"));
});

test("a missing recipient, facility or report cannot acknowledge or mark a critical notification read", async () => {
  for (const config of [{ notification: null }, { facility: null }, { alerts: [] }]) {
    const calls = fixture(config);
    assert.equal((await acknowledgeNotificationAction({ id: "notice" })).ok, false);
    assert.ok(!calls.includes("api_acknowledge_critical_result"));
    assert.ok(!calls.includes("api_mark_notification_read"));
  }
});

test("an ambiguous result or mutation error leaves the notification unread", async () => {
  for (const mutation of [{ data: null }, { data: {} }, { data: false }, { data: { ok: false } }, { error: { message: "denied" } }]) {
    const calls = fixture({ mutation });
    assert.equal((await acknowledgeNotificationAction({ id: "notice" })).ok, false);
    assert.ok(!calls.includes("api_mark_notification_read"));
  }
});

test("retry after a failed mark-read observes the saved acknowledgement and avoids a duplicate mutation", async () => {
  fixture({ persist: true, readError: { message: "unavailable" } });
  assert.equal((await acknowledgeNotificationAction({ id: "notice" })).ok, false);
  const calls = fixture({ alerts: [], confirmed: [{ ...pendingAlert, acknowledged_at: "2026-07-05T10:00:00Z" }] });
  assert.equal((await acknowledgeNotificationAction({ id: "notice" })).ok, true);
  assert.ok(!calls.includes("api_acknowledge_critical_result"));
  assert.ok(calls.includes("api_mark_notification_read"));
});

test("an unlisted report or incomplete facility list cannot establish clinical acknowledgement", async () => {
  fixture({ alerts: Array.from({ length: 50 }, (_, i) => ({ alert_id: String(i), diagnostic_report_id: "another-report" })) });
  assert.equal(await readReportAlertStatus("report"), "unavailable");
  assert.equal((await acknowledgeReportAlerts("report")).ok, false);
});


test("facility visibility alone cannot acknowledge another recipient's critical result", async () => {
  const calls = fixture({ notification: { ...ownNotification, resource_id: "another-report" } });
  assert.equal(await readReportAlertStatus("report"), "unavailable");
  assert.equal((await acknowledgeReportAlerts("report")).ok, false);
  assert.ok(!calls.includes("api_acknowledge_critical_result"));
});

test("the recipient can acknowledge an older alert outside the bell's first page", async () => {
  fixture({ persist: true });
  const original = globalThis.ackFixture.supabase.rpc;
  globalThis.ackFixture.supabase.rpc = async (name, args) => {
    if (name === "api_list_my_notifications" && args.p_offset === 0) {
      return { data: Array.from({ length: 20 }, (_, i) => ({ id: String(i), kind: "ordinary" })) };
    }
    return original(name, args);
  };
  assert.equal((await acknowledgeReportAlerts("report")).ok, true);
});

test("marked:false requires evidence that this recipient already read this notification", async () => {
  const notice = { ...ownNotification, kind: "ordinary", read_at: null };
  fixture({ notification: notice, readResult: { marked: false } });
  assert.equal((await acknowledgeNotificationAction({ id: "notice" })).ok, false);
  const original = globalThis.ackFixture.supabase.rpc;
  globalThis.ackFixture.supabase.rpc = async (name, args) => {
    const result = await original(name, args);
    if (name === "api_mark_notification_read") notice.read_at = "2026-11-17T10:00:00Z";
    return result;
  };
  assert.equal((await acknowledgeNotificationAction({ id: "notice" })).ok, true);
});
