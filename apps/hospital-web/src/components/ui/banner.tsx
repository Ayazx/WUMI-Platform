const tones = {
  success: "border-success/40 bg-success-surface text-success",
  warn: "border-warn/40 bg-warn-surface text-warn",
  danger: "border-danger/40 bg-danger-surface text-danger",
} as const;

export type BannerTone = keyof typeof tones;

/**
 * Persistent message strip. Refusals must be readable, not a toast that vanishes
 * before it is read (WF-09). Announced to screen readers (role="status").
 */
export function Banner({
  tone = "success",
  children,
}: {
  tone?: BannerTone;
  children: React.ReactNode;
}) {
  return (
    <p role="status" className={`mb-5 rounded-[var(--radius-sm)] border px-3 py-2 text-sm ${tones[tone]}`}>
      {children}
    </p>
  );
}
