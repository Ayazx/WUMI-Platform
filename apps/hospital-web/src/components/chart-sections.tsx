"use client";

import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

type Section = { id: string; label: string; content: ReactNode };

export function ChartSections({ sections }: { sections: Section[] }) {
  const prefix = useId();
  const [selected, setSelected] = useState("visit");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const active = sections.some((section) => section.id === selected)
    ? selected
    : sections[0]?.id;

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = sections.length - 1;
    let target: number;
    switch (event.key) {
      case "ArrowLeft":
        target = index === 0 ? last : index - 1;
        break;
      case "ArrowRight":
        target = index === last ? 0 : index + 1;
        break;
      case "Home":
        target = 0;
        break;
      case "End":
        target = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelected(sections[target].id);
    tabs.current[target]?.focus();
  }

  return (
    <div className="mt-4 print:[&_button]:hidden print:[&_form]:hidden print:[&_details:has(input)]:hidden">
      <div
        role="tablist"
        aria-label="Patient chart sections"
        className="mb-5 flex flex-wrap gap-1 border-b border-line pb-2 print:hidden"
      >
        {sections.map(({ id, label }, index) => (
          <button
            key={id}
            type="button"
            id={prefix + "-tab-" + id}
            role="tab"
            aria-selected={active === id}
            aria-controls={prefix + "-panel-" + id}
            tabIndex={active === id ? 0 : -1}
            ref={(node) => {
              tabs.current[index] = node;
            }}
            onClick={() => setSelected(id)}
            onKeyDown={(event) => moveFocus(event, index)}
            className={`min-h-10 rounded-[var(--radius-sm)] px-3 text-sm font-semibold ${active === id ? "bg-accent-surface text-accent-ink" : "text-ink-2 hover:bg-hover"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {sections.map(({ id, label, content }) => (
        <section
          key={id}
          role="tabpanel"
          id={prefix + "-panel-" + id}
          aria-labelledby={prefix + "-tab-" + id}
          tabIndex={0}
          className={
            active === id ? "space-y-5" : "hidden space-y-5 print:block"
          }
        >
          <h2 className="hidden pt-4 text-lg font-semibold print:block">
            {label}
          </h2>
          {content}
        </section>
      ))}
    </div>
  );
}
