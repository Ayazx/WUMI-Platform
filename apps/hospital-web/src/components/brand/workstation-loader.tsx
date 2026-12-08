"use client";

import { useSyncExternalStore } from "react";
import { AuroraBackdrop } from "@/components/brand/aurora-backdrop";
import { WumiLogo } from "@/components/brand/wumi-logo";
import styles from "./workstation-loader.module.css";

const noSubscribe = () => () => {};
// Server renders a neutral line; the client swaps in its own local time of day after hydration.
const greetingNow = () => {
  const h = new Date().getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

/** `full` fills the viewport (layout fallback before the shell exists); otherwise it sits inside the shell. */
export function WorkstationLoader({ full = false }: { full?: boolean }) {
  const greeting = useSyncExternalStore(noSubscribe, greetingNow, () => "Welcome back");

  return (
    <div
      className={`${styles.root} relative isolate grid w-full place-items-center overflow-hidden bg-surface px-6 text-ink ${
        full ? "min-h-dvh" : "min-h-[60vh] rounded-[var(--radius-lg)]"
      }`}
    >
      <AuroraBackdrop guilloche={false} swell={1} />
      <div className={`${styles.glow} ${styles.glowTide}`} aria-hidden="true" />
      <div className={`${styles.glow} ${styles.glowBrand}`} aria-hidden="true" />
      <span role="status" className="sr-only">
        Loading workstation…
      </span>

      <div className="relative grid justify-items-center gap-7 text-center" aria-hidden="true">
        <WumiLogo variant="mark" size="lg" decorative className={`${styles.mark} size-28`} />
        <div className={`${styles.copy} grid gap-2`}>
          <p className="text-3xl font-semibold tracking-tight text-ink">{greeting}</p>
          <p className={`${styles.ellipsis} text-sm text-ink-2`}>
            Opening your workstation<span>.</span>
            <span>.</span>
            <span>.</span>
          </p>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden bg-line" aria-hidden="true">
        <div className={`${styles.bar} h-full w-2/5`} />
      </div>
    </div>
  );
}
