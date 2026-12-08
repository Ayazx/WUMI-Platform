"use client";

import { formatDay } from "@/lib/clinic-time";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCircle2, X } from "lucide-react";
import { ModalSurface } from "./ui/modal-surface";
import type { ReportAlertStatus } from "@/lib/report-alerts";
import { acknowledgeNotificationAction } from "@/lib/notification-actions";

export type NotificationItem = {
  id: string;
  title: string;
  body?: string | null;
  kind?: string | null;
  resource_type?: string | null;
  resource_id?: string | null;
  created_at?: string | null;
  read_at?: string | null;
  alertStatus?: ReportAlertStatus;
};

function isCriticalNotification(kind: string | null | undefined): boolean {
  return kind === "result_critical" || kind === "result_critical_escalation";
}

function formatNotificationTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 16).replace("T", " ");
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatDay(iso);
}

function formatKindLabel(kind: string | null | undefined): string | null {
  if (!kind) return null;
  return kind
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function NotificationBell({
  notifications,
  incomplete = false,
}: {
  notifications: readonly NotificationItem[] | null;
  incomplete?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(() => new Set());
  const [failure, setFailure] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const unreadCount = (notifications ?? []).filter(
    (item) => !item.read_at && !acknowledgedIds.has(item.id),
  ).length;

  function handleAcknowledge(item: NotificationItem) {
    setPendingId(item.id);
    setFailure(null);
    startTransition(async () => {
      try {
        const result = await acknowledgeNotificationAction({ id: item.id, kind: item.kind, resourceId: item.resource_id });
        if (result.ok) {
          setAcknowledgedIds((prev) => new Set(prev).add(item.id));
          router.refresh();
        } else {
          setFailure(item.id);
        }
      } catch {
        setFailure(item.id);
      } finally {
        setPendingId(null);
      }
    });
  }

  return (
    <div className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          notifications === null ? "Notifications unavailable" : unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-line-strong bg-raised text-ink-2 shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-hover hover:text-ink"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
      </button>
      {notifications === null && <span aria-hidden="true" className="pointer-events-none absolute -right-1 -top-1 rounded-full bg-warn-surface px-1 text-xs font-bold text-warn">!</span>}
      {unreadCount > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-bold leading-none text-accent-fg"
        >
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}

      {open && (
        <ModalSurface label="Notifications" onClose={() => setOpen(false)} triggerRef={triggerRef} initialFocusRef={closeRef} className="max-w-lg">
          <div className="flex items-center justify-between gap-2 border-b border-line bg-band/70 px-4 py-3">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-2">
              Notifications
            </span>
            <span className="font-mono text-[11px] text-ink-3 tabular-nums">
              {notifications === null ? "Unavailable" : unreadCount > 0 ? `${unreadCount} unread` : incomplete ? "Loaded updates" : "All read"}
            </span>
            <button type="button" ref={closeRef} aria-label="Close notifications" onClick={() => setOpen(false)} className="rounded-[var(--radius-sm)] p-2 text-ink-2 hover:bg-hover"><X className="h-4 w-4" aria-hidden="true" /></button>
          </div>

          {incomplete && <p role="status" className="border-b border-line px-4 py-2 text-sm text-ink-2">Some notifications could not be displayed. <button type="button" className="text-accent-ink underline" onClick={() => router.refresh()}>Try again</button></p>}
          {notifications === null ? (
            <div role="status" className="p-5 text-sm text-ink-2">Notifications could not be loaded. <button type="button" onClick={() => router.refresh()} className="rounded px-2 py-1 text-accent-ink underline">Try again</button></div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-8 text-center">
              <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-full border border-line bg-sunken text-success">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-ink">All caught up</p>
              <p className="mt-1 text-xs text-ink-3">
                New clinical alerts and facility updates will appear here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {notifications.map((item) => {
                const isCritical = isCriticalNotification(item.kind);
                const isAcknowledged =
                  item.alertStatus === "acknowledged" || acknowledgedIds.has(item.id);
                const isUnread = !item.read_at && !acknowledgedIds.has(item.id);
                const detail = item.body || formatKindLabel(item.kind);
                return (
                  <li
                    key={item.id}
                    className={`px-4 py-3 transition-colors hover:bg-hover/60 ${
                      isUnread ? "bg-accent-surface/25" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-2">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                            isUnread
                              ? isCritical
                                ? "bg-danger"
                                : "bg-tide"
                              : "bg-line-strong"
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold leading-snug text-ink">
                            {item.title}
                          </p>
                          {detail && (
                            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-3">
                              {detail}
                            </p>
                          )}
                          {isCritical && (
                            <div className="mt-2">
                              {failure === item.id && <p role="alert" className="mb-2 text-xs text-danger">The update could not be confirmed. Check your facility and try again.</p>}
                              {item.alertStatus === "unavailable" && !isAcknowledged && <p className="mb-2 text-xs text-ink-2">Acknowledgement status unavailable.</p>}
                              {isAcknowledged ? (
                                <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-success">
                                  <CheckCircle2
                                    className="h-3 w-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                  Acknowledged
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleAcknowledge(item)}
                                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-2.5 py-1 text-[11px] font-semibold text-danger transition-colors duration-150 hover:border-danger disabled:opacity-50"
                                >
                                  {isPending && pendingId === item.id
                                    ? "Acknowledging…"
                                    : "Acknowledge critical result"}
                                </button>
                              )}
                              {isAcknowledged && isUnread && <button type="button" disabled={isPending} onClick={() => handleAcknowledge(item)} className="ms-2 rounded px-2 py-1 text-xs text-accent-ink underline">Mark notification read</button>}
                            </div>
                          )}
                        </div>
                      </div>
                      {item.created_at && (
                        <span className="shrink-0 font-mono text-[10px] text-ink-3 tabular-nums">
                          {formatNotificationTime(item.created_at)}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ModalSurface>
      )}
    </div>
  );
}
