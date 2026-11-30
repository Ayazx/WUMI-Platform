/**
 * One mapping from a domain status to a label and a tone. Never pick a colour
 * per screen (WF-06). Unknown statuses render neutrally rather than crashing on
 * a status the UI has not learned yet.
 */
const statuses: Record<string, { label: string; tone: "neutral" | "open" | "active" | "done" | "closed" }> = {
  // appointments
  booked: { label: "Expected", tone: "open" },
  arrived: { label: "In waiting room", tone: "active" },
  fulfilled: { label: "Seen", tone: "done" },
  cancelled: { label: "Cancelled", tone: "closed" },
  no_show: { label: "No-show", tone: "closed" },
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
  // orders / prescriptions
  ordered: { label: "Ordered", tone: "open" },
  claimed: { label: "Claimed", tone: "active" },
  resulted: { label: "Resulted", tone: "active" },
  signed: { label: "Signed", tone: "done" },
  dispensed: { label: "Dispensed", tone: "done" },
  refused: { label: "Refused", tone: "closed" },
};

const tones = {
  neutral: "bg-raised text-ink-3 border-line-strong",
  open: "bg-accent-surface text-accent-ink border-accent/40",
  active: "bg-warn-surface text-warn border-warn/40",
  done: "bg-success-surface text-success border-success/40",
  closed: "bg-danger-surface text-danger border-danger/40",
} as const;

export function StatusBadge({ status }: { status: string }) {
  const meta = statuses[status] ?? {
    label: status.replace(/_/g, " "),
    tone: "neutral" as const,
  };
  return (
    <span
      className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tones[meta.tone]}`}
    >
      {meta.label}
    </span>
  );
}
