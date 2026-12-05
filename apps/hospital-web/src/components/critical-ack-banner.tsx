"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { acknowledgeReportAlerts } from "@/lib/notification-actions";

export type FlaggedAnalyte = {
  code: string;
  name: string;
  value: string;
  unit: string;
  flag: string;
  reference: string;
  critical?: boolean;
};

const CRITICAL_FLAGS = new Set(["LL", "HH", "CRIT", "AA"]);
const ABNORMAL_FLAGS = new Set(["L", "H", "A"]);
type AlertStatus = "pending" | "acknowledged" | "unavailable";

export function CriticalAckBanner({ orderId, flaggedAnalytes, reportId, released = false, alertStatus = "unavailable" }: {
  orderId: string;
  flaggedAnalytes: FlaggedAnalyte[];
  reportId?: string;
  released?: boolean;
  alertStatus?: AlertStatus;
}) {
  const router = useRouter();
  const [reviewed, setReviewed] = useState<string | null>(null);
  const [ackError, setAckError] = useState(false);
  const [pending, startTransition] = useTransition();
  const items = flaggedAnalytes.filter(item => CRITICAL_FLAGS.has(item.flag) || ABNORMAL_FLAGS.has(item.flag));
  if (items.length === 0) return null;

  const hasCritical = items.some(item => item.critical || CRITICAL_FLAGS.has(item.flag));
  const clinicalAlert = released && hasCritical;
  const signature = JSON.stringify([orderId, reportId, items]);
  const complete = clinicalAlert ? alertStatus === "acknowledged" : reviewed === signature;
  const heading = hasCritical ? "Critical result" : "Abnormal result";
  function acknowledge() {
    if (clinicalAlert) {
      if (!reportId || alertStatus !== "pending") return;
      const id = reportId;
      startTransition(async () => {
        setAckError(false);
        try {
          const response = await acknowledgeReportAlerts(id);
          setAckError(!response.ok);
          router.refresh();
        } catch {
          setAckError(true);
        }
      });
    } else {
      setReviewed(signature);
    }
  }

  return (
    <section aria-label={heading + " review"} className={`print:hidden rounded-[var(--radius-md)] border p-4 ${hasCritical ? "border-danger/45 bg-danger-surface" : "border-warn/45 bg-warn-surface"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={`flex items-center gap-2 font-semibold ${hasCritical ? "text-danger" : "text-warn"}`}>
            {hasCritical ? <ShieldAlert className="h-4 w-4" aria-hidden="true" /> : <AlertTriangle className="h-4 w-4" aria-hidden="true" />}
            {heading}{items.length > 1 ? "s" : ""} to review
          </h2>
          <p className="mt-1 text-sm text-ink-2">{clinicalAlert ? "Review the released finding and its clinical alert." : "Check each flagged value and reference range."}</p>
        </div>
        {complete ? <p role="status" className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />{clinicalAlert ? "Clinical alert acknowledged" : "Reviewed in this view"}
          </p> : clinicalAlert && (alertStatus !== "pending" || !reportId)
          ? <p className="text-sm text-ink-2">Clinical alert status unavailable at this facility.</p>
          : <button type="button" onClick={acknowledge} disabled={pending}
              className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink">
              {pending ? "Acknowledging…" : clinicalAlert ? "Acknowledge critical result" : "Mark findings reviewed"}
            </button>}
      </div>
      {ackError && <p role="alert" className="mt-2 text-sm font-semibold text-danger">Acknowledgement could not be confirmed. Refresh the report to check the alert status.</p>}
      <ul className="mt-3 space-y-1 text-sm text-ink">
        {items.map((item, index) => <li key={item.code + ":" + index} className="break-words">
          <strong>{item.name}</strong> · <span className="font-mono tabular-nums">{item.value} {item.unit}</span>
          {" · "}{CRITICAL_FLAGS.has(item.flag) ? "Critical" : "Abnormal"} ({item.flag})
          {item.reference && item.reference !== "—" && <> · Reference {item.reference}</>}
        </li>)}
      </ul>
    </section>
  );
}
