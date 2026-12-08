export const CRITICAL_FLAGS = new Set(["LL", "HH", "CRIT", "AA"]);
export const ABNORMAL_FLAGS = new Set(["L", "H", "A"]);

function flagBadgeClass(flag: string, critical: boolean): string {
  const upper = flag.toUpperCase();
  if (critical || CRITICAL_FLAGS.has(upper)) {
    return "border-danger/45 bg-danger-surface text-danger";
  }
  if (ABNORMAL_FLAGS.has(upper)) {
    return "border-warn/45 bg-warn-surface text-warn";
  }
  if (upper === "N") {
    return "border-success/35 bg-success-surface text-success";
  }
  return "border-line-strong bg-raised text-ink-3";
}

export const FLAG_LABELS: Record<string, string> = {
  LL: "Critically low",
  HH: "Critically high",
  CRIT: "Critical",
  AA: "Critically abnormal",
  L: "Low",
  H: "High",
  A: "Abnormal",
  N: "Normal",
};

export function ResultFlag({ flag, critical = false }: { flag: string; critical?: boolean }) {
  const label = critical ? "Critical" : FLAG_LABELS[flag.trim().toUpperCase()];
  return (
    <span
      className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${flagBadgeClass(flag, critical)}`}
    >
      {label ? `${label} (${flag})` : flag}
    </span>
  );
}
