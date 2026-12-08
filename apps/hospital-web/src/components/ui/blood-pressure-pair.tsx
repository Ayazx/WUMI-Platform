"use client";

import { useEffect, useRef } from "react";

/**
 * Inside a vitals form: a blood pressure needs both readings, systolic above diastolic.
 * Checked in the browser so a half-entered BP does not round-trip and clear the other vitals.
 */
export function BloodPressurePair({ systolic = "systolic", diastolic = "diastolic" }: { systolic?: string; diastolic?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    const sys = form?.elements.namedItem(systolic);
    const dia = form?.elements.namedItem(diastolic);
    if (!form || !(sys instanceof HTMLInputElement) || !(dia instanceof HTMLInputElement)) return;
    const check = () => {
      const s = sys.value.trim();
      const d = dia.value.trim();
      dia.setCustomValidity(s && !d ? "Enter the diastolic reading too, or clear the systolic." : "");
      sys.setCustomValidity(
        d && !s ? "Enter the systolic reading too, or clear the diastolic."
          : s && d && Number(s) < Number(d) ? "Systolic must be higher than diastolic." : "",
      );
    };
    check();
    form.addEventListener("input", check);
    return () => form.removeEventListener("input", check);
  }, [systolic, diastolic]);
  return <span ref={ref} hidden />;
}
