import { WumiLogo } from "@/components/brand/wumi-logo";

export function WorkstationLoader({ full = false }: { full?: boolean }) {
  return (
    <div
      role="status"
      className={`grid place-items-center bg-surface px-6 text-ink ${full ? "min-h-dvh" : "min-h-[50vh]"}`}
    >
      <div className="grid justify-items-center gap-5 text-center">
        <div className="workstation-loader-mark relative grid size-24 place-items-center rounded-3xl border border-line-strong bg-raised">
          <WumiLogo variant="mark" size="lg" decorative className="relative z-10" />
          <span aria-hidden="true" className="workstation-loader-ring absolute inset-[-5px] rounded-[1.75rem]" />
        </div>
        <p className="text-sm font-semibold tracking-wide text-ink-2">Loading workstation…</p>
      </div>
    </div>
  );
}
