/**
 * One mapping from a domain status to a label and a tone. Never pick a colour
 * per screen (WF-06). Unknown statuses render neutrally rather than crashing on
 * a status the UI has not learned yet.
 */
const statuses: Record<
  string,
  { label: string; tone: "neutral" | "open" | "active" | "done" | "closed" }
> = {
  // appointments
  booked: { label: "Expected", tone: "open" },
  arrived: { label: "In waiting room", tone: "active" },
  fulfilled: { label: "Seen", tone: "done" },
  cancelled: { label: "Cancelled", tone: "closed" },
  no_show: { label: "No-show", tone: "closed" },
  noshow: { label: "No-show", tone: "closed" },
  // invoices
  draft: { label: "Draft", tone: "neutral" },
  issued: { label: "Issued", tone: "open" },
  partially_paid: { label: "Partially paid", tone: "open" },
  paid: { label: "Paid", tone: "done" },
  void: { label: "Void", tone: "closed" },
  // rails ledger (one truth across billing and rails)
  accrued: { label: "Accrued", tone: "open" },
  invoiced: { label: "Invoiced", tone: "active" },
  settled: { label: "Settled", tone: "done" },
  provisional: { label: "Provisional", tone: "active" },
  // orders / prescriptions
  ordered: { label: "Ordered", tone: "open" },
  claimed: { label: "Claimed", tone: "active" },
  resulted: { label: "Resulted", tone: "active" },
  signed: { label: "Signed", tone: "done" },
  dispensed: { label: "Dispensed", tone: "done" },
  "on-hold": { label: "On hold", tone: "active" },
  refused: { label: "Refused", tone: "closed" },
  // prescription refills
  requested: { label: "Requested", tone: "open" },
  approved: { label: "Approved", tone: "done" },
  // clinical referrals
  pending: { label: "Pending", tone: "open" },
  accepted: { label: "Accepted", tone: "active" },
  completed: { label: "Completed", tone: "done" },
  declined: { label: "Declined", tone: "closed" },
};

const tones = {
  neutral: "bg-raised text-ink-3 border-line-strong",
  open: "bg-accent-surface text-accent-ink border-accent-ink/35",
  active: "bg-warn-surface text-warn border-warn/35",
  done: "bg-success-surface text-success border-success/35",
  closed: "bg-danger-surface text-danger border-danger/35",
} as const;

/** The badge's words without the badge, for prose such as a printed receipt. */
export function statusLabel(status: string): string {
  return statuses[status]?.label ?? status.replace(/_/g, " ");
}

export function StatusBadge({ status }: { status: string }) {
  const meta = statuses[status] ?? {
    label: status.replace(/_/g, " "),
    tone: "neutral" as const,
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] shadow-[var(--lift-sm)] transition-colors duration-150 ease-[var(--ease-out-expo)] ${tones[meta.tone]}`}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      {meta.label}
    </span>
  );
}
