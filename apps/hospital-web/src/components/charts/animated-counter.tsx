"use client";

import { useEffect, useRef, useState } from "react";

export type AnimatedCounterProps = {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
};

function formatDisplay(
  value: number,
  decimals: number,
  prefix: string,
  suffix: string,
): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = safe.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${prefix}${formatted}${suffix}`;
}

/**
 * SSR-safe tabular-nums counter: renders the exact target value immediately on SSR
 * (zero flash of 0, zero hydration mismatch) and smoothly interpolates on subsequent
 * value changes (e.g. timeframe switch) honoring prefers-reduced-motion.
 */
export function AnimatedCounter({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  durationMs = 380,
  className = "",
}: AnimatedCounterProps) {
  const [displayed, setDisplayed] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = endVal;

    if (startVal === endVal) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || durationMs <= 0) {
      const id = window.requestAnimationFrame(() => setDisplayed(endVal));
      return () => window.cancelAnimationFrame(id);
    }

    let rafId = 0;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      // outExpo ease matching Wumi Motion Doctrine
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplayed(startVal + (endVal - startVal) * eased);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplayed(endVal);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return (
    <span className={`font-mono tabular-nums ${className}`.trim()}>
      {formatDisplay(displayed, decimals, prefix, suffix)}
    </span>
  );
}
