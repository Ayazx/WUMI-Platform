"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import {
  suggestClinicalPhrases,
  type ClinicalFieldKey,
  type ClinicalSpecialty,
  type VocabularyEntry,
} from "@/lib/clinical-autocomplete";

const CONTROL_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent-ink";

export function ClinicalAutocompleteInput({
  id,
  name,
  initial,
  specialty,
  fieldKey,
  multiline = false,
  rows = 2,
  placeholder,
  describedBy,
  maxLength = 6000,
  customEntries,
  onValueChange,
}: {
  id: string;
  name: string;
  initial: string;
  specialty: ClinicalSpecialty;
  fieldKey: ClinicalFieldKey;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  describedBy?: string;
  maxLength?: number;
  customEntries?: readonly VocabularyEntry[];
  onValueChange?: (next: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const [focused, setFocused] = useState(false);
  const [atEnd, setAtEnd] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [beforeCompletion, setBeforeCompletion] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const listId = `${id}-clinical-options`;
  const options =
    focused && atEnd && !dismissed
      ? suggestClinicalPhrases({
          input: value,
          specialty,
          fieldKey,
          customEntries,
        })
      : [];
  const activeOption = activeIndex >= 0 ? options[activeIndex] : undefined;

  function focusField() {
    if (multiline) {
      textareaRef.current?.focus();
    } else {
      inputRef.current?.focus();
    }
  }

  function updateValue(next: string) {
    setValue(next);
    onValueChange?.(next);
  }

  function accept(completion: string) {
    setBeforeCompletion(value);
    updateValue(completion);
    setActiveIndex(-1);
    setDismissed(true);
    focusField();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && options.length > 0) {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((prev) =>
        prev === -1
          ? delta === 1
            ? 0
            : options.length - 1
          : (prev + delta + options.length) % options.length,
      );
    } else if (event.key === "Escape" && options.length > 0) {
      event.preventDefault();
      setDismissed(true);
      setActiveIndex(-1);
    } else if (
      ((event.key === "Tab" && !event.shiftKey) || event.key === "Enter") &&
      options.length > 0
    ) {
      // With nothing highlighted, Tab/Enter take the top suggestion (as the field hint says)
      // instead of moving on or submitting the visit note.
      event.preventDefault();
      accept((activeOption ?? options[0]).completion);
    }
  }

  const sharedProps = {
    id,
    name,
    className: CONTROL_CLASS,
    role: "combobox" as const,
    "aria-autocomplete": "list" as const,
    "aria-expanded": options.length > 0,
    "aria-controls": options.length > 0 ? listId : undefined,
    "aria-activedescendant": activeOption ? `${listId}-${activeIndex}` : undefined,
    "aria-describedby": describedBy,
    autoComplete: "off",
    placeholder,
    maxLength,
    "data-consultation-initial": initial,
    value,
    onFocus: () => setFocused(true),
    onBlur: () => {
      setFocused(false);
      setActiveIndex(-1);
    },
    onSelect: (event: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const target = event.currentTarget;
      setAtEnd(
        target.selectionStart === target.value.length &&
          target.selectionEnd === target.value.length,
      );
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const target = event.currentTarget;
      updateValue(target.value);
      setBeforeCompletion(null);
      setAtEnd(target.selectionStart === target.value.length);
      setDismissed(false);
      setActiveIndex(-1);
    },
    onKeyDown: handleKeyDown,
  };

  return (
    <div className="relative">
      {multiline ? (
        <textarea ref={textareaRef} rows={rows} {...sharedProps} />
      ) : (
        <input ref={inputRef} {...sharedProps} />
      )}
      {beforeCompletion !== null && (
        <button
          type="button"
          className="mt-1 text-xs font-medium text-accent-ink underline"
          onClick={() => {
            updateValue(beforeCompletion);
            setBeforeCompletion(null);
            focusField();
          }}
        >
          Undo completion
        </button>
      )}
      {options.length > 0 && (
        <ul
          role="listbox"
          id={listId}
          aria-label="Specialty vocabulary suggestions"
          className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-[var(--radius-sm)] border border-line bg-raised p-1 shadow-[var(--lift-md)]"
        >
          {options.map((option, index) => (
            <li
              key={`${option.specialty}-${option.fieldKey}-${option.phrase}`}
              role="option"
              aria-selected={index === activeIndex}
              id={`${listId}-${index}`}
              className={`flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-sm hover:bg-hover ${
                index === activeIndex ? "bg-accent-surface text-accent-ink" : "text-ink"
              }`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => accept(option.completion)}
            >
              <span className="min-w-0 flex-1">{option.phrase}</span>
              {option.codeValue && (
                <span className="shrink-0 font-mono text-[11px] text-ink-3">
                  {option.codeValue}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
