"use client";

import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

type Section = { key: string; label: string; content: ReactNode };

export function PatientSections({
  label,
  sections,
  initialSection,
}: {
  label: string;
  sections: Section[];
  initialSection?: string;
}) {
  const group = useId();
  const [selected, setSelected] = useState(initialSection ?? sections[0].key);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowRight":
        next = (index + 1) % sections.length;
        break;
      case "ArrowLeft":
        next = (index + sections.length - 1) % sections.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = sections.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelected(sections[next].key);
    buttons.current[next]?.focus();
  }

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label={label}
        className="flex flex-wrap gap-2 border-b border-line pb-3 print:hidden"
      >
        {sections.map((section, index) => (
          <button
            key={section.key}
            ref={(button) => {
              buttons.current[index] = button;
            }}
            type="button"
            id={group + "-tab-" + section.key}
            role="tab"
            aria-selected={selected === section.key}
            aria-controls={group + "-panel-" + section.key}
            tabIndex={selected === section.key ? 0 : -1}
            onClick={() => setSelected(section.key)}
            onKeyDown={(event) => moveFocus(event, index)}
            className={
              selected === section.key
                ? "rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg"
                : "rounded-[var(--radius-sm)] bg-raised px-3 py-2 text-sm font-medium text-ink-2 hover:bg-hover"
            }
          >
            {section.label}
          </button>
        ))}
      </div>
      {sections.map((section) => (
        <div
          key={section.key}
          id={group + "-panel-" + section.key}
          role="tabpanel"
          aria-labelledby={group + "-tab-" + section.key}
          tabIndex={0}
          className={
            selected === section.key
              ? "space-y-5"
              : "hidden space-y-5"
          }
        >
          {section.content}
        </div>
      ))}
    </div>
  );
}
