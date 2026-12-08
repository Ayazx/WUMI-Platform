"use client";

import { useEffect, useRef } from "react";
import { normalizeIdentifier } from "@/lib/patient-onboarding.mjs";
import { normalizePhone } from "@/lib/patient-registration.mjs";

/**
 * Mirrors saveMinimumIdentity's phone and ID checks in the browser, so a typo is
 * caught before the round trip that would clear every field the patient typed.
 */
export function IdentityCheck() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const el = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
    const check = () => {
      const phone = el("phone") as HTMLInputElement | null;
      const idType = el("idType")?.value;
      const idValue = el("idValue") as HTMLInputElement | null;
      if (phone) {
        phone.setCustomValidity(
          !phone.value.trim() || normalizePhone(phone.value) ? "" : "Enter a Pakistani mobile number, for example 0300 1234567.",
        );
      }
      if (idValue) {
        const v = idValue.value.trim();
        let msg = "";
        if (idType === "cnic" || idType === "bform") {
          if (!normalizeIdentifier(v)) msg = "Enter the 13 digits of your CNIC or B-form, for example 35202-1234567-1.";
        } else if (idType === "passport") {
          if (!/^[A-Z0-9]{6,12}$/.test(v.toUpperCase())) msg = "Enter your passport number: 6 to 12 letters and digits.";
        }
        idValue.setCustomValidity(msg);
      }
    };
    check();
    form.addEventListener("input", check);
    form.addEventListener("change", check);
    return () => {
      form.removeEventListener("input", check);
      form.removeEventListener("change", check);
    };
  }, []);
  return <span ref={ref} hidden />;
}
