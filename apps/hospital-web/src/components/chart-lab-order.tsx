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
    </div>
  );
}
