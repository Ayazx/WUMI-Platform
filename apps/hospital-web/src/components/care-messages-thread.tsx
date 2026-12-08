"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCheck, Send } from "lucide-react";

export type CareMessageCategory =
  | "general"
  | "follow_up"
  | "lab_question"
  | "medication"
  | "appointment";

export type CareMessageSenderRole =
  | "patient"
  | "clinician"
  | "nurse"
  | "pharmacist"
  | "lab"
  | "admin";

/** Shape returned by api_list_care_messages (migration 0218). */
export type CareMessageRecord = {
  id: string;
  patient_id: string;
  facility_id: string;
  facility_name: string | null;
  sender_user_id: string;
  sender_name: string | null;
  sender_role: CareMessageSenderRole;
  category: CareMessageCategory;
  body: string;
  reply_to_id: string | null;
  read_by_patient_at: string | null;
  read_by_facility_at: string | null;
  is_mine: boolean;
  created_at: string;
};

export type CareMessageActionResult = {
  ok: boolean;
  error?: string;
};

const CATEGORY_LABELS: Record<CareMessageCategory, string> = {
  general: "General",
  follow_up: "Follow-up",
  lab_question: "Lab question",
  medication: "Medication",
  appointment: "Appointment",
};

const ROLE_LABELS: Record<CareMessageSenderRole, string> = {
  patient: "Patient",
  clinician: "Clinician",
  nurse: "Nurse",
  pharmacist: "Pharmacist",
  lab: "Lab",
  admin: "Admin",
};

const MIN_BODY_LENGTH = 2;
const MAX_BODY_LENGTH = 2000;

/** Fixed clinic timezone so server and browser render identical timestamps (no hydration drift). */
const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : TIME_FORMAT.format(d);
}

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

const LABEL_CLASS = "mb-1 block text-xs font-semibold text-ink-2";

type CareMessagesThreadProps = {
  messages: CareMessageRecord[];
  viewerKind: "patient" | "staff";
  facilityName: string;
  sendMessageAction: (formData: FormData) => Promise<CareMessageActionResult>;
  markReadAction?: () => Promise<void>;
};

export function CareMessagesThread({
  messages,
  viewerKind,
  facilityName,
  sendMessageAction,
  markReadAction,
}: CareMessagesThreadProps) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<CareMessageCategory>("general");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const unreadKey = messages
    .filter(
      (m) =>
        !m.is_mine &&
        (viewerKind === "patient" ? m.read_by_patient_at === null : m.read_by_facility_at === null),
    )
    .map((m) => m.id)
    .join(",");
  const lastMarkedKeyRef = useRef<string>("");

  useEffect(() => {
    const thread = scrollRef.current;
    if (!thread || !markReadAction || !unreadKey) return;
    let cancelled = false;
    let inView = false;
    function markVisibleThread() {
      if (!inView || document.visibilityState !== "visible" || window.matchMedia("print").matches ||
          lastMarkedKeyRef.current === unreadKey || !markReadAction) return;
      lastMarkedKeyRef.current = unreadKey;
      markReadAction()
        .then(() => { if (!cancelled) router.refresh(); })
        .catch(() => { if (!cancelled) lastMarkedKeyRef.current = ""; });
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      markVisibleThread();
    });
    observer.observe(thread);
    document.addEventListener("visibilitychange", markVisibleThread);
    return () => {
      cancelled = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", markVisibleThread);
    };
  }, [markReadAction, unreadKey, router]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = body.trim();
    if (trimmed.length < MIN_BODY_LENGTH) {
      setErrorMessage(`Type at least ${MIN_BODY_LENGTH} characters before sending.`);
      return;
    }
    if (trimmed.length > MAX_BODY_LENGTH) {
      setErrorMessage(`Messages can be at most ${MAX_BODY_LENGTH} characters.`);
      return;
    }
    setErrorMessage(null);

    const fd = new FormData();
    fd.set("body", trimmed);
    fd.set("category", category);

    startTransition(async () => {
      const result = await sendMessageAction(fd);
      if (!result.ok) {
        setErrorMessage(result.error ?? "Unable to send this message. Try again.");
        return;
      }
      setBody("");
      setCategory("general");
      router.refresh();
    });
  }

  return (
    <section
      aria-labelledby="care-messages-title"
      className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="care-messages-title" className="text-sm font-semibold text-ink">
          Care messages
        </h2>
        <p className="text-xs text-ink-3">
          {viewerKind === "patient" ? `Conversation with ${facilityName}` : `The patient and the ${facilityName} care team see this conversation`}
        </p>
      </div>

      <div
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label="Message history"
        className="mt-4 max-h-[420px] overflow-y-auto rounded-[var(--radius-md)] border border-line bg-surface p-3"
      >
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-3">
            {viewerKind === "patient"
              ? "No messages yet. Send a note to your care team below."
              : "No messages yet. Send the patient a note below. They see it in their portal."}
          </p>
        ) : (
          <ol className="space-y-3">
            {messages.map((m) => {
              const readAt = viewerKind === "patient" ? m.read_by_facility_at : m.read_by_patient_at;
              return (
                <li key={m.id} className={`flex ${m.is_mine ? "justify-end" : "justify-start"}`}>
                  <article
                    className={`max-w-[85%] rounded-[var(--radius-md)] border px-3.5 py-2.5 sm:max-w-[70%] ${
                      m.is_mine
                        ? "border-accent-ink/35 bg-accent-surface"
                        : "border-line bg-sunken"
                    }`}
                  >
                    <header className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-3">
                      <span className="font-semibold text-ink-2">
                        {m.is_mine ? "You" : m.sender_name ?? "Care team"}
                      </span>
                      <span className="rounded-[var(--radius-sm)] border border-line-strong px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.04em]">
                        {ROLE_LABELS[m.sender_role]}
                      </span>
                      <span className="rounded-[var(--radius-sm)] border border-line px-1.5 py-0.5 text-[10px]">
                        {CATEGORY_LABELS[m.category]}
                      </span>
                    </header>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm text-ink">{m.body}</p>
                    <footer className="mt-1.5 flex items-center justify-end gap-2 text-[11px] text-ink-3">
                      <time dateTime={m.created_at} className="font-mono tabular-nums">
                        {formatTime(m.created_at)}
                      </time>
                      {m.is_mine && (
                        <span className="inline-flex items-center gap-1">
                          {readAt ? (
                            <CheckCheck className="h-3 w-3 text-accent-ink" aria-hidden="true" />
                          ) : (
                            <Check className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{readAt ? "Read" : "Sent"}</span>
                        </span>
                      )}
                    </footer>
                  </article>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3 border-t border-line pt-4">
        {errorMessage && (
          <p
            role="alert"
            className="rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {errorMessage}
          </p>
        )}

        <div className="sm:w-1/2">
          <label htmlFor="care-message-category" className={LABEL_CLASS}>
            Category
          </label>
          <select
            id="care-message-category"
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value as CareMessageCategory)}
            className={INPUT_CLASS}
          >
            {(Object.keys(CATEGORY_LABELS) as CareMessageCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABELS[key]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="care-message-body" className="text-xs font-semibold text-ink-2">
              Your message
            </label>
            <span
              id="care-message-body-count"
              className={`font-mono text-[11px] tabular-nums ${
                body.length > MAX_BODY_LENGTH ? "text-danger" : "text-ink-3"
              }`}
            >
              {body.length} / {MAX_BODY_LENGTH} characters
            </span>
          </div>
          <textarea
            id="care-message-body"
            name="body"
            rows={3}
            maxLength={MAX_BODY_LENGTH}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-describedby="care-message-body-count"
            placeholder={
              viewerKind === "patient"
                ? "Describe your question or update for the care team…"
                : "Write to the patient: results, instructions or a follow-up…"
            }
            className={INPUT_CLASS}
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPending ? "Sending…" : "Send message"}</span>
          </button>
        </div>
      </form>
    </section>
  );
}

