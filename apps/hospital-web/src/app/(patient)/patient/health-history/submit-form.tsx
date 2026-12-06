"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { submitIntake } from "./actions";

export function SubmitIntakeForm({
  patientId, mode, initialShare, doneHref, staff,
}: { patientId: string | null; mode: string; initialShare: boolean; doneHref: string; staff?: boolean }) {
  const router = useRouter();
  const [share, setShare] = useState(initialShare);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const requestId = useRef(crypto.randomUUID());

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          try {
            const res = await submitIntake({ patientId, mode, share, requestId: requestId.current });
            requestId.current = crypto.randomUUID();
            if (!res.ok) setError(res.error);
            else router.push(doneHref);
          } catch {
            setError("We could not reach the server. Nothing was lost; try again.");
          }
        });
      }}
    >
      {error && <Banner tone="warn">{error}</Banner>}
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" className="mt-0.5 h-4 w-4" checked={share} onChange={(e) => setShare(e.target.checked)} />
        <span>
          {staff ? "The patient agrees to share" : "Share"} this history with doctors {staff ? "they see" : "I see"} in future.
          <span className="block text-xs text-ink-3">
            If unticked, only the team treating {staff ? "the patient" : "you"} during an open visit can see it.
          </span>
        </span>
      </label>
      <p className="text-xs text-ink-3">
        Everything here is marked &ldquo;reported by {staff ? "the patient" : "you"}&rdquo; until a clinician confirms it.
      </p>
      <Button type="submit" variant="primary" disabled={pending} aria-busy={pending || undefined}>
        {pending ? "Submitting…" : "Submit health history"}
      </Button>
    </form>
  );
}
