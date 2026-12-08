"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import type { ClinicalAction, ClinicalFeedback } from "@/app/(shell)/operations/inpatient/action-support";
import { Banner } from "@/components/ui/banner";

export function ClinicalForm({ action, requestId, children }: {
  action: ClinicalAction; requestId: string; children: ReactNode;
}) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<ClinicalFeedback>(null);
  const [pending, startTransition] = useTransition();
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (feedback) alert.current?.focus();
  }, [feedback]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(async () => {
      const result = await action(null, data);
      setFeedback(result);
      // A refusal must not sit under the previous save's success banner, which lives in ?done=.
      const url = new URL(window.location.href);
      if (result && url.searchParams.has("done")) {
        url.searchParams.delete("done");
        router.replace(url.pathname + url.search, { scroll: false });
      }
    });
  }

  return <form onSubmit={submit} className="grid gap-3" method="post" aria-busy={pending}>
    <input type="hidden" name="requestId" value={requestId} />
    {feedback && <div tabIndex={-1} ref={alert}><Banner tone="warn">{feedback.error}</Banner></div>}
    <fieldset disabled={pending} className="grid min-w-0 gap-3">
      {children}
    </fieldset>
    {pending && <p role="status" className="text-sm text-ink-2">Saving clinical record…</p>}
  </form>;
}

export function BoardRefresh() {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" &&
        !document.querySelector("[data-triage-board] details[open], [data-triage-board] dialog[open], [data-triage-board] form:focus-within, [data-triage-board] form[aria-busy=true]")) {
        refresh(() => router.refresh());
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [router]);
  return <button type="button" className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink"
    onClick={() => refresh(() => router.refresh())} disabled={refreshing}>
    {refreshing ? "Refreshing…" : "Refresh triage board"}
  </button>;
}
