"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCircle2 } from "lucide-react";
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
  return iso.slice(0, 10);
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
}: {
  notifications: readonly NotificationItem[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(
    () =>
      new Set(
        notifications
          .filter((item) => isCriticalNotification(item.kind) && Boolean(item.read_at))
          .map((item) => item.id),
      ),
  );
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter(
    (item) => !item.read_at && !acknowledgedIds.has(item.id),
  ).length;

  function handleAcknowledge(item: NotificationItem) {
    setPendingId(item.id);
    startTransition(async () => {
      const result = await acknowledgeNotificationAction({
        id: item.id,
        kind: item.kind,
        resourceId: item.resource_id,
      });
      setPendingId(null);
      if (result.ok) {
        setAcknowledgedIds((prev) => {
          const next = new Set(prev);
          next.add(item.id);
          return next;
        });
        router.refresh();
      }
    });
  }

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    const onPointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-line-strong bg-raised text-ink-2 shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-hover hover:text-ink"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
      </button>
      {unreadCount > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-bold leading-none text-accent-fg"
        >
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-[var(--radius-md)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line bg-band/70 px-4 py-3">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-2">
              Notifications
            </span>
            <span className="font-mono text-[11px] text-ink-3 tabular-nums">
              {unreadCount > 0 ? `${unreadCount} unread` : "All read"}
            </span>
          </div>

          {notifications.length === 0 ? (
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
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {notifications.map((item) => {
                const isCritical = isCriticalNotification(item.kind);
                const isAcknowledged =
                  Boolean(item.read_at) || acknowledgedIds.has(item.id);
                const isUnread = !isAcknowledged;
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
                                  disabled={isPending && pendingId === item.id}
                                  onClick={() => handleAcknowledge(item)}
                                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-2.5 py-1 text-[11px] font-semibold text-danger transition-colors duration-150 hover:border-danger disabled:opacity-50"
                                >
                                  {isPending && pendingId === item.id
                                    ? "Acknowledging…"
                                    : "Acknowledge"}
                                </button>
                              )}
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
        </div>
      )}
    </div>
  );
}
