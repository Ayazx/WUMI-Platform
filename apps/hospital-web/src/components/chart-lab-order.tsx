"use client";

import { useId, useState } from "react";

const tests = [
  { code: "58410-2", name: "CBC panel" },
  { code: "57021-8", name: "CBC with automated differential · Blood" },
  { code: "4548-4", name: "HbA1c · Blood" },
  { code: "718-7", name: "Hemoglobin concentration · Blood" },
  { code: "3016-3", name: "TSH · Serum or plasma" },
  { code: "2345-7", name: "Glucose · Serum or plasma" },
  { code: "2160-0", name: "Creatinine · Serum or plasma" },
  // Matrix D99: electrolytes, chemistry panel and lipids were missing; all are in the LOINC catalog.
  { code: "24323-8", name: "Comprehensive metabolic panel · Serum or plasma" },
  { code: "2823-3", name: "Potassium · Serum or plasma" },
  { code: "2951-2", name: "Sodium · Serum or plasma" },
  { code: "3094-0", name: "Urea nitrogen · Serum or plasma" },
  { code: "1742-6", name: "ALT · Serum or plasma" },
  { code: "2093-3", name: "Cholesterol · Serum or plasma" },
  { code: "6690-2", name: "White cell count · Blood" },
];

export function ChartLabOrder({ inputClass }: { inputClass: string }) {
  const selectId = useId();
  const [code, setCode] = useState("");
  const selected = tests.find((test) => test.code === code);
  return (
    <div className="grid gap-1 text-sm font-medium text-ink-2">
      <label htmlFor={selectId}>Lab test</label>
      <select
        id={selectId}
        name="code"
        required
        value={code}
        onChange={(event) => setCode(event.target.value)}
        className={inputClass}
      >
        <option value="">Choose a test</option>
        {tests.map((test) => (
          <option key={test.code} value={test.code}>
            {test.name} ({test.code})
          </option>
        ))}
      </select>
      <input type="hidden" name="display" value={selected?.name ?? ""} />
      <label htmlFor={`${selectId}-priority`} className="mt-2">Priority</label>
      <select id={`${selectId}-priority`} name="priority" defaultValue="routine" className={inputClass}>
        <option value="routine">Routine</option>
        <option value="urgent">Urgent</option>
        <option value="stat">STAT (immediately)</option>
      </select>
    </div>
  );
}
