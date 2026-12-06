import Image from "next/image";

export type WumiLogoSize = "xs" | "sm" | "md" | "lg";

export type WumiLogoProps = {
  /** 'full' ONLY for primary headers, footers, auth top bar, and print letterheads. 'mark' everywhere else. */
  variant: "full" | "mark";
  size?: WumiLogoSize;
  /** Optional monochrome override for thermal/A4 print or single-ink badges */
  monochrome?: boolean;
  /** Set true when paired with adjacent visible "Wumi" text so screen readers do not repeat the label. */
  decorative?: boolean;
  className?: string;
};

const MARK_SIZE_PX: Record<WumiLogoSize, number> = {
  xs: 20,
  sm: 24,
  md: 28,
  lg: 36,
};

const FULL_HEIGHT_CLASS: Record<WumiLogoSize, string> = {
  xs: "h-[22px]",
  sm: "h-[26px]",
  md: "h-[30px]",
  lg: "h-[38px]",
};

/**
 * Official Wumi Health brand logo component.
 * - `variant="mark"` renders the exact 3-path calligraphic W + dot emblem using CSS variables
 *   (`--brand-mark-w`, `--brand-mark-dot`) so theme contrast and print ink stay governed by `globals.css`.
 * - `variant="full"` renders the official full wordmark lockup matching `wumihealth.com`.
 */
export function WumiLogo({
  variant,
  size = "md",
  monochrome = false,
  decorative = false,
  className = "",
}: WumiLogoProps) {
  if (variant === "full") {
    const heightClass = FULL_HEIGHT_CLASS[size];
    return (
      <Image
        src="/brand/wumi-logo-full.png"
        alt={decorative ? "" : "Wumi Health"}
        width={320}
        height={151}
        unoptimized
        aria-hidden={decorative || undefined}
        className={`wumi-logo-full ${monochrome ? "wumi-logo-full-mono-dark" : ""} block w-auto shrink-0 select-none ${heightClass} ${className}`.trim()}
      />
    );
  }

  const px = MARK_SIZE_PX[size];
  const wFill = monochrome ? "currentColor" : "var(--brand-mark-w)";
  const dotFill = monochrome ? "currentColor" : "var(--brand-mark-dot)";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 8972.53 8972.53"
      width={px}
      height={px}
      fillRule="nonzero"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Wumi Health"}
      aria-hidden={decorative || undefined}
      className={`shrink-0 select-none ${className}`.trim()}
    >
      {!decorative && <desc>Wumi Health emblem</desc>}
      <path
        d="M7343.43 1597.57C7343.43 1188.16 7675.33 856.259 8084.74 856.259C8494.16 856.259 8826.05 1188.16 8826.05 1597.57C8826.05 2006.99 8494.16 2338.88 8084.74 2338.88C7675.33 2338.88 7343.43 2006.99 7343.43 1597.57Z"
        fill={dotFill}
      />
      <path
        d="M207.698 5674.37C207.698 5674.37 42.3366 5690.66 18.4686 5397.31C-5.39944 5103.96-138.748 1874.08 3213.17 589.408C3213.17 589.408 4910.48 96.4162 6543.76 761.914C6543.76 761.914 7060.94 956.986 6948.61 1274.99C6869.81 1485.11 6475.82 1274.99 6475.82 1274.99C6475.82 1274.99 3358.75-194.789 1170.6 2744.26C1170.6 2744.26 445.866 3590.81 445.866 5397.31C445.866 5397.31 469.604 5674.37 207.698 5674.37Z"
        fill={wFill}
      />
      <path
        className="wumi-mark-stroke"
        pathLength={100}
        d="M8655 2790.02C8638.64 2790.61 8621.39 2793.35 8603.36 2798.44C8603.36 2798.44 8377.68 2827.5 8423.69 3008.09C8423.69 3008.09 8704.22 5148.5 7437.93 7035.38C6363.04 8463.17 5590.3 7579.17 5520.9 7487.07C5395.61 7345.02 5074.54 6882.28 5420.78 6511.92C5420.78 6511.92 6647.47 4850.6 6495.83 3850.73C6275.37 3053.47 5661.06 3256.99 5345.39 3471.59C5345.39 3471.59 5073.59 3694.51 4944.81 3967.26C4424.66 5033.89 4558.45 6081.68 4558.45 6081.68C4622.93 6948.39 4375.53 7035.39 4360.84 7069.08C4140.45 7322.48 2718.73 8566.31 2258.23 7544.73C1959.15 6938.04 2447.95 5061.63 2662.65 4612.95C2877.35 4164.26 3170.01 3609.13 2965.08 3471.59C2965.08 3471.59 2754.89 3228.68 2301.67 4135.11C1848.46 5041.54 1134.41 7085.57 1959.19 8130.67C2783.97 9175.78 4305.4 8058.31 4716.01 7421.2C4716.01 7421.2 5214.01 8483.51 6081.79 8419.32C6081.79 8419.32 8108.28 8549.61 8886.1 4850.61C8886.1 4850.61 9162.37 2771.81 8655 2790.02ZM5861.74 3727.96C5868.63 3728.19 5875.57 3728.74 5882.53 3729.6C6079.9 3815.79 5952.01 4405.27 5952.01 4405.27C5952.01 4405.27 5659.8 5352.46 5031.14 6107.94C5031.14 6107.94 5142.99 5236.43 5148.88 5082.9C5154.67 4931.78 5427.87 3713.36 5861.74 3727.96Z"
        fill={wFill}
      />
    </svg>
  );
}
