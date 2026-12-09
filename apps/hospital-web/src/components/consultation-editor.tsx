"use client";

import { useActionState, useId, useRef, useState, type KeyboardEvent } from "react";
import { ClinicalAutocompleteInput } from "@/components/clinical-autocomplete-input";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  CLINICAL_SPECIALTIES,
  SPECIALTY_LABELS,
  specialtyForVisitTemplate,
  type ClinicalFieldKey,
  type ClinicalSpecialty,
} from "@/lib/clinical-autocomplete";
import {
  consultationGroups,
  consultationSuggestions,
  isVisitTemplate,
  visitTemplates,
  type ConsultationDocument,
  type VisitTemplate,
} from "@/lib/consultation";

const control = "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent-ink";
const labelClass = "mb-1 block text-sm font-medium text-ink-2";
type Definition = (typeof consultationGroups)[number]["fields"][number];
type Result = { error: string | null };

function TermInput({ name, id, initial, kind, describedBy }: {
  name: string; id: string; initial: string; kind: "symptoms" | "exam"; describedBy?: string;
}) {
  const [value, update] = useState(initial);
  const [focused, setFocused] = useState(false);
  const [atEnd, setAtEnd] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(-1);
  const [beforeCompletion, setBeforeCompletion] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = `${id}-options`;
  const options = focused && atEnd && !dismissed ? consultationSuggestions(value, kind) : [];
  const current = options[active];

  function accept(completion: string) {
    setBeforeCompletion(value);
    update(completion);
    setActive(-1);
    setDismissed(true);
    inputRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && options.length) {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActive((selected) => selected === -1
        ? direction === 1 ? 0 : options.length - 1
        : (selected + direction + options.length) % options.length);
    } else if (event.key === "Escape" && options.length) {
      event.preventDefault();
      setDismissed(true);
      setActive(-1);
    } else if ((event.key === "Tab" && !event.shiftKey || event.key === "Enter") && options.length) {
      // As in ClinicalAutocompleteInput: with nothing highlighted, take the top suggestion.
      event.preventDefault();
      accept((current ?? options[0]).completion);
    }
  }

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        name={name}
        className={control}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={options.length ? listId : undefined}
        aria-activedescendant={current ? `${listId}-${active}` : undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        data-consultation-initial={initial}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); setActive(-1); }}
        onSelect={(event) => setAtEnd(event.currentTarget.selectionStart === event.currentTarget.value.length
          && event.currentTarget.selectionEnd === event.currentTarget.value.length)}
        onChange={(event) => {
          update(event.currentTarget.value);
          setBeforeCompletion(null);
          setAtEnd(event.currentTarget.selectionStart === event.currentTarget.value.length);
          setDismissed(false);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        maxLength={6000}
      />
      {beforeCompletion !== null && (
        <button type="button" className="mt-1 text-xs font-medium text-accent-ink underline" onClick={() => {
          update(beforeCompletion);
          setBeforeCompletion(null);
          inputRef.current?.focus();
        }}>Undo completion</button>
      )}
      {options.length > 0 && (
        <ul role="listbox" id={listId} aria-label="Terminology suggestions" className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-[var(--radius-sm)] border border-line bg-raised p-1 shadow-[var(--lift-md)]">
          {options.map((candidate, index) => (
            <li
              role="option"
              aria-selected={index === active}
              id={`${listId}-${index}`}
              key={candidate.term}
              className={`cursor-pointer rounded px-2 py-1.5 text-sm hover:bg-hover ${index === active ? "bg-accent-surface text-accent-ink" : "text-ink"}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => accept(candidate.completion)}
            >
              {candidate.term}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function autocompleteFieldKeyFor(field: Definition): ClinicalFieldKey | null {
  if (field.mode === "exam") return "examFindings";
  if (field.key === "advice") return "advice";
  if (field.key === "returnPrecautions") return "returnPrecautions";
  if (field.key === "followUp") return "followUp";
  return null;
}

function ConsultationInput({ field, initial, specialty }: { field: Definition; initial: string; specialty: ClinicalSpecialty }) {
  const generatedId = useId();
  const id = field.key === "note" ? "encounter-note" : generatedId;
  const name = field.key === "note" ? "note" : `clinical-${field.key}`;
  const hintId = field.hint ? `${id}-hint` : undefined;
  const selectedOption = field.options?.find((entry) => entry.value === initial || entry.label === initial);
  const unmatchedOption = field.options && initial && !selectedOption;
  const initialValue = selectedOption?.value ?? (unmatchedOption ? "__retain__" : initial);
  const [value, setValue] = useState(initialValue);
  const autocompleteKey = autocompleteFieldKeyFor(field);
  return (
    <div className={field.key === "note" || field.key.endsWith("Additional") ? "sm:col-span-2" : undefined}>
      <label htmlFor={id} className={labelClass}>{field.label}</label>
      {field.hint && <p id={hintId} className="mb-1.5 text-xs text-ink-3">{field.hint}</p>}
      {field.mode === "symptoms" ? (
        <TermInput name={name} id={id} initial={initial} kind="symptoms" describedBy={hintId} />
      ) : autocompleteKey ? (
        <ClinicalAutocompleteInput
          id={id}
          name={name}
          initial={initial}
          specialty={specialty}
          fieldKey={autocompleteKey}
          multiline={field.mode !== "exam"}
          rows={2}
          describedBy={hintId}
        />
      ) : field.mode === "options" ? (
        <>
          {unmatchedOption && <p className="mb-1.5 text-xs text-ink-3">Previously recorded value: {initial}. Choose another value to revise this field.</p>}
          <select id={id} name={name} className={control} value={value} onChange={(event) => setValue(event.target.value)} aria-describedby={hintId} data-consultation-initial={initialValue}>
            {unmatchedOption && <option value="__retain__">Keep previously recorded value</option>}
            <option value="">No entry</option>
            {field.options?.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
          </select>
        </>
      ) : field.mode === "date" || field.mode === "text" ? (
        <input type={field.mode} id={id} name={name} className={control} value={value} onChange={(event) => setValue(event.target.value)} maxLength={6000} aria-describedby={hintId} data-consultation-initial={initial} />
      ) : (
        <textarea id={id} name={name} className={control} value={value} onChange={(event) => setValue(event.target.value)} rows={field.key === "note" ? 5 : 2} maxLength={6000} aria-describedby={hintId} placeholder={field.key === "note" ? "Clinical note" : undefined} data-consultation-initial={initial} />
      )}
    </div>
  );
}

export function ConsultationEditor({
  action, patientId, encounterId, requestId, expectedUpdatedAt, reason, assessment, legacyNote,
  document, classCode, stale, emergencyOption = false,
}: {
  action: (previous: Result, form: FormData) => Promise<Result>;
  patientId: string;
  encounterId?: string;
  requestId?: string;
  expectedUpdatedAt?: string;
  reason: string;
  assessment: string;
  legacyNote: string;
  document: ConsultationDocument | null;
  classCode?: string | null;
  stale: boolean;
  emergencyOption?: boolean;
}) {
  const initialTemplate = document?.template ?? (classCode === "VR" ? "telehealth" : "acute-gp");
  const [template, setTemplate] = useState<VisitTemplate>(initialTemplate);
  const [specialty, setSpecialty] = useState<ClinicalSpecialty>(() => specialtyForVisitTemplate(initialTemplate));
  const [visitAssessment, setVisitAssessment] = useState(assessment);
  const [state, submit] = useActionState(action, { error: null });
  const fields = new Map(document?.fields.map((entry) => [entry.key, entry.value]));
  const knownFields = new Set(consultationGroups.flatMap((group) => group.fields.map((field) => field.key)));
  const additionalFields = document?.fields.filter((field) => !knownFields.has(field.key)) ?? [];
  const templateId = useId();
  const specialtyId = useId();
  const assessmentId = "encounter-assessment";
  return (
    <form id="consultation-editor" action={submit} autoComplete="off" className="grid gap-4 p-5">
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="encounterId" value={encounterId ?? ""} />
      <input type="hidden" name="requestId" value={requestId ?? ""} />
      <input type="hidden" name="expectedUpdatedAt" value={expectedUpdatedAt ?? ""} />
      {state.error && <p role="status" className="rounded-[var(--radius-sm)] bg-warn-surface p-3 text-sm text-warn">{state.error} Your draft on this screen was kept.</p>}
      {stale && <p role="status" className="rounded-[var(--radius-sm)] bg-warn-surface p-3 text-sm text-warn">Another editor changed the narrative. Review the current note below before reorganizing it into fields.</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={labelClass} htmlFor="encounter-reason">Reason for visit</label>
          <ClinicalAutocompleteInput
            id="encounter-reason"
            name="reason"
            initial={reason}
            specialty={specialty}
            fieldKey="chiefComplaint"
            maxLength={1000}
            placeholder="Reason for visit"
          />
        </div>
        <div>
          <label className={labelClass} htmlFor={templateId}>Consultation template</label>
          <select id={templateId} name="consultationTemplate" className={control} value={template} data-consultation-initial={initialTemplate} onChange={(event) => {
            if (isVisitTemplate(event.target.value)) {
              setTemplate(event.target.value);
              setSpecialty(specialtyForVisitTemplate(event.target.value));
            }
          }}>
            {visitTemplates.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </select>
          <p className="mt-1.5 text-xs text-ink-3">{visitTemplates.find((entry) => entry.id === template)?.prompt}</p>
        </div>
        <div>
          <label className={labelClass} htmlFor={specialtyId}>Vocabulary pack</label>
          <select
            id={specialtyId}
            className={control}
            value={specialty}
            onChange={(event) => setSpecialty(event.target.value as ClinicalSpecialty)}
          >
            {CLINICAL_SPECIALTIES.map((spec) => (
              <option key={spec} value={spec}>{SPECIALTY_LABELS[spec]}</option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-ink-3">Type ≥2 chars; Tab/Enter accepts. Denied &amp; laterality qualifiers are preserved.</p>
        </div>
      </div>
      {classCode === "EMER" ? (
        <p className="text-sm font-semibold text-ink">Emergency department visit<input type="hidden" name="emergency" value="on" /></p>
      ) : emergencyOption && (
        <label className="flex items-start gap-2.5 text-sm text-ink">
          <input type="checkbox" name="emergency" className="mt-0.5 h-4 w-4 accent-[var(--accent-text)]" />
          <span>This is an emergency department visit
            <span className="block text-xs text-ink-3">The ED board can then match it to a triage case, and the patient can be admitted from it. This cannot be undone.</span>
          </span>
        </label>
      )}
      {consultationGroups.map(({ title, fields: definitions }) => (
        <details key={title} open={title === "Assessment and plan"} className="rounded-[var(--radius-sm)] border border-line bg-sunken/40">
          <summary className="cursor-pointer px-3 py-2.5 font-semibold text-ink">{title}</summary>
          <div className="grid gap-3.5 border-t border-line p-3 sm:grid-cols-2">
            {title === "Assessment and plan" && (
              <div className="sm:col-span-2">
                <label htmlFor={assessmentId} className={labelClass}>Assessment</label>
                <textarea id={assessmentId} name="assessment" rows={3} className={control} value={visitAssessment} onChange={(event) => setVisitAssessment(event.target.value)} maxLength={6000} placeholder="Assessment" data-consultation-initial={assessment} />
              </div>
            )}
            {definitions.map((field) => (
              <ConsultationInput key={field.key} field={field} specialty={specialty} initial={fields.get(field.key) ?? (field.key === "note" && !document ? legacyNote : "")} />
            ))}
          </div>
        </details>
      ))}
      {additionalFields.length > 0 && (
        <details className="rounded-[var(--radius-sm)] border border-line bg-sunken/40">
          <summary className="cursor-pointer px-3 py-2.5 font-semibold text-ink">Other saved fields</summary>
          <dl className="grid gap-3 border-t border-line p-3 text-sm sm:grid-cols-2">
            {additionalFields.map((field) => (
              <div key={field.key}>
                <dt className="font-medium text-ink">{field.label}</dt>
                <dd className="whitespace-pre-wrap text-ink-2">{field.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <SubmitButton className="w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
        {encounterId ? "Save visit note" : "Start visit and save note"}
      </SubmitButton>
    </form>
  );
}
