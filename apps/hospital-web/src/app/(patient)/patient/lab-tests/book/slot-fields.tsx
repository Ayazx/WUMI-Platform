"use client";

import { useRef } from "react";

// Mirrors parseBookingForm in the browser, so a past or far time is refused before the form is sent
// (a refused submit reloads the page and the patient loses the tests and address they entered).
export function SlotFields({ today, maxDate, fieldClass, controlClass }: { today: string; maxDate: string; fieldClass: string; controlClass: string }) {
  const date = useRef<HTMLInputElement>(null);
  const time = useRef<HTMLInputElement>(null);
  const check = () => {
    const d = date.current, t = time.current;
    if (!d || !t) return;
    t.setCustomValidity("");
    if (!d.value || !t.value) return;
    const slot = new Date(`${d.value}T${t.value}:00+05:00`).getTime();
    if (slot - Date.now() < -5 * 60_000) t.setCustomValidity("That time has already passed. Choose a later time.");
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={fieldClass}>Date
        <input ref={date} type="date" name="date" required min={today} max={maxDate} onInput={check} className={controlClass} />
      </label>
      <label className={fieldClass}>Time (Pakistan time)
        <input ref={time} type="time" name="time" required step={900} onInput={check} className={controlClass} />
      </label>
    </div>
  );
}
