import type { CSSProperties, ReactNode } from "react";

export type MotionEnterProps = {
  children: ReactNode;
  /** Optional stagger delay in milliseconds (capped smoothly at 240ms to keep interfaces snappy). */
  delayMs?: number;
  className?: string;
};

/**
 * Lightweight CSS-driven vertical settle primitive (`6px`, `260ms outExpo`).
 * Zero client JS required, zero hydration mismatch, instant end-state under `prefers-reduced-motion: reduce`.
 */
export function MotionEnter({ children, delayMs = 0, className = "" }: MotionEnterProps) {
  const clampedDelay = Math.max(0, Math.min(240, delayMs));
  const style: CSSProperties | undefined =
    clampedDelay > 0 ? { animationDelay: `${clampedDelay}ms` } : undefined;

  return (
    <div className={`wumi-enter ${className}`.trim()} style={style}>
      {children}
    </div>
  );
}
