import { clinicToday, formatTimestamp } from "@/lib/clinic-time";
import { FileText } from "lucide-react";
import { UploadField } from "@/app/(onboarding)/practice/setup/upload-field";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import {
  allowedDecisions,
  decisionNeedsEvidence,
  decisionNeedsReason,
  DOCUMENT_LABELS,
  type CredentialKind,
  type ReviewDecision,
} from "@/lib/practitioner-onboarding";
import { createServerSupabase } from "@/lib/supabase/server";
import { reviewPractitioner } from "../actions";

export const instant = false;

type Detail = {
  id: string;
  status: string;
  practice_type: "medical" | "dental";
  pmdc_registration_no: string;
  registration_category: string;
  name_on_register: string;
  father_name_on_register: string | null;
  specialties: { code: string; display: string | null; verified: boolean; certificate_document_id?: string; qualification?: { degree?: string; institution?: string; year?: number | string } }[];
  documents: { id: string; kind: CredentialKind; mime: string; size_bytes: number; bucket: string; path: string; uploaded_at: string; current?: boolean }[];
  decision_reason: string | null;
  expires_at: string | null;
  awaiting_second_approval: boolean;
  is_own_request: boolean;
  submitted_at: string | null;
  decided_at: string | null;
  history: { decision: string; from_status: string | null; to_status: string; reason: string | null; at: string }[];
};

const DECISION_COPY: Record<ReviewDecision, { label: string; tone: "primary" | "danger" }> = {
  start_review: { label: "Start review", tone: "primary" },
  request_info: { label: "Ask the applicant for more information", tone: "primary" },
  approve: { label: "Approve and set up the practice", tone: "primary" },
  reject: { label: "Reject", tone: "danger" },
  suspend: { label: "Suspend practice", tone: "danger" },
  reinstate: { label: "Reinstate with new evidence", tone: "primary" },
};
const OK_COPY: Record<string, string> = {
  in_review: "Review started.",
  needs_info: "Sent back to the applicant with your note.",
  no_verified_specialty: "No specialty was verified, so nothing was set up and the application went back to the applicant.",
  approved: "Approved. The practice, membership and specialties are set up.",
  first_approval: "First approval recorded. A second super-admin must approve before the practice is set up.",
  rejected: "Rejected with your reason.",
  suspended: "Suspended. Bookings are paused and the profile is hidden.",
};
const field =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink outline-none focus:border-accent-ink";
const label = "mb-1.5 block text-xs font-medium text-ink-2";
const stamp = (value: string | null | undefined) => formatTimestamp(value);

export default async function PractitionerVerificationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_get_practitioner_verification", { p_id: id });
  const header = (
    <PageHeader kicker="Practitioner verification" title={(data as Detail | null)?.name_on_register ?? "Application"} backHref="/platform/practitioner-verifications" backLabel="Verification queue" />
  );
  if (error || !data) {
    return (
      <div className="space-y-6">
        {header}
        <Banner tone="warn">{refusal(error?.message ?? "not_found")}</Banner>
      </div>
    );
  }
  const detail = data as Detail;
  // Five-minute links, signed with the reviewer's own session under the storage SELECT policy.
  const signed = detail.documents.length
    ? await supabase.storage.from("practitioner-credentials").createSignedUrls(detail.documents.map((d) => d.path), 300)
    : { data: [], error: null };
  // A specialty certificate names its specialty, so two certificates can be told apart.
  const certFor = new Map(detail.specialties.map((sp) => [sp.certificate_document_id, sp.display ?? sp.code]));
  const docLabel = (d: (typeof detail.documents)[number]) =>
    d.kind === "specialty_certificate" && certFor.get(d.id)
      ? `${DOCUMENT_LABELS[d.kind]} (${certFor.get(d.id)})`
      : DOCUMENT_LABELS[d.kind] ?? d.kind;
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  const decisions = detail.is_own_request ? [] : allowedDecisions(detail.status);

  return (
    <div className="space-y-6">
      {header}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok && <Banner>{OK_COPY[sp.ok] ?? "Saved."}</Banner>}
      {detail.is_own_request && <Banner tone="warn">{refusal("self_review_forbidden")}</Banner>}
      {detail.awaiting_second_approval && (
        <Banner tone="warn">One approval is recorded. A different super-admin must approve with their own register check.</Banner>
      )}

      <SectionCard title="What the applicant sent">
        <div className="mb-4"><StatusBadge status={detail.status} /></div>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-ink-3">PMDC registration</dt><dd className="font-mono text-ink">{detail.pmdc_registration_no}</dd></div>
          <div><dt className="text-xs text-ink-3">Registration type</dt><dd className="text-ink-2">{detail.registration_category}</dd></div>
          <div><dt className="text-xs text-ink-3">Practice</dt><dd className="text-ink-2">{detail.practice_type === "dental" ? "Dental (solo)" : "Medical (solo)"}</dd></div>
          <div><dt className="text-xs text-ink-3">Name on register</dt><dd className="text-ink-2">{detail.name_on_register}</dd></div>
          <div><dt className="text-xs text-ink-3">Father&apos;s name</dt><dd className="text-ink-2">{detail.father_name_on_register ?? "—"}</dd></div>
          <div><dt className="text-xs text-ink-3">CNIC</dt><dd className="text-ink-2">On file as a fingerprint only</dd></div>
          <div><dt className="text-xs text-ink-3">Submitted</dt><dd className="text-ink-2">{stamp(detail.submitted_at)}</dd></div>
          <div><dt className="text-xs text-ink-3">Valid until</dt><dd className="text-ink-2">{detail.expires_at ?? "—"}</dd></div>
        </dl>
        <h3 className="mt-5 text-sm font-semibold text-ink">Claimed specialties</h3>
        <ul className="mt-2 space-y-1 text-sm text-ink-2">
          {detail.specialties.map((s) => (
            <li key={s.code}>
              <strong>{s.display ?? s.code}</strong>: {s.qualification?.degree}, {s.qualification?.institution}, {s.qualification?.year}
              {s.verified && <span className="ms-2 text-xs text-success">verified</span>}
            </li>
          ))}
        </ul>
        <h3 className="mt-5 text-sm font-semibold text-ink">Documents (links last 5 minutes)</h3>
        {signed.error && <p role="status" className="text-sm text-warn">Document links could not be created. Reload the page.</p>}
        <ul className="mt-2 space-y-1 text-sm">
          {detail.documents.map((d) => (
            <li key={d.id} className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-ink-3" aria-hidden="true" />
              {urls.get(d.path) ? (
                <a href={urls.get(d.path) ?? undefined} target="_blank" rel="noreferrer noopener" className="text-accent-ink hover:underline">{docLabel(d)}</a>
              ) : (
                <span className="text-ink-2">{docLabel(d)}</span>
              )}
              <span className="text-xs text-ink-3">{Math.ceil(d.size_bytes / 1024)} KB · {formatTimestamp(d.uploaded_at)}</span>
              {d.current === false && <span className="text-xs font-medium text-warn">Not part of the current application</span>}
            </li>
          ))}
        </ul>
      </SectionCard>

      {decisions.map((decision) => (
        <SectionCard key={decision} title={DECISION_COPY[decision].label}>
          <form action={reviewPractitioner} className="space-y-4">
            <input type="hidden" name="id" value={detail.id} />
            <input type="hidden" name="decision" value={decision} />
            <input type="hidden" name="requestId" value={crypto.randomUUID()} />
            {decisionNeedsEvidence(decision) && (
              <>
                <p className="text-sm text-ink-3">
                  Look the registration up on the PMDC register yourself. Record what you saw; approval is refused without it.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor={`${decision}-url`} className={label}>Register page you checked (pmdc.pk)</label>
                    <input id={`${decision}-url`} name="register_url" type="url" required placeholder="https://www.pmdc.pk/…" className={field} />
                  </div>
                  <div>
                    <label htmlFor={`${decision}-status`} className={label}>Registration status shown</label>
                    <input id={`${decision}-status`} name="registration_status_seen" required placeholder="For example: Valid" className={field} />
                  </div>
                  <div>
                    <label htmlFor={`${decision}-valid`} className={label}>Valid until (as shown on the register)</label>
                    <input id={`${decision}-valid`} name="registration_valid_until" type="date" required min={new Date(Date.parse(`${clinicToday()}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)} className={field} />
                  </div>
                  <div className="sm:col-span-2">
                    <UploadField kind="register_screenshot" name="register_screenshot_document_id" label="Screenshot of the register entry" required accept="image/png,image/jpeg,image/webp,application/pdf" />
                  </div>
                </div>
                <fieldset className="space-y-3">
                  <legend className={label}>Specialties: verify each one against the register</legend>
                  {detail.specialties.map((s) => (
                    <div key={s.code} className="grid gap-2 rounded-[var(--radius-sm)] border border-line p-3 sm:grid-cols-[1fr_auto]">
                      <input type="hidden" name="claimed_code" value={s.code} />
                      <span className="text-sm font-medium text-ink">{s.display ?? s.code}</span>
                      <span className="flex gap-4 text-sm text-ink-2">
                        <label className="inline-flex items-center gap-1"><input type="radio" name={`verify_${s.code}`} value="yes" required /> Verified</label>
                        <label className="inline-flex items-center gap-1"><input type="radio" name={`verify_${s.code}`} value="no" /> Not on register</label>
                      </span>
                      <input aria-label={`Qualification seen for ${s.display ?? s.code}`} name={`seen_${s.code}`} required placeholder="Qualification shown on the register, e.g. FCPS Cardiology, or Not listed" className={`${field} sm:col-span-2`} />
                    </div>
                  ))}
                </fieldset>
                <label className="flex items-start gap-2 text-sm text-ink-2">
                  <input type="checkbox" name="name_and_father_name_match" value="yes" required className="mt-1" />
                  The name and father&apos;s name on the register match the application.
                </label>
                <label className="flex items-start gap-2 text-sm text-ink-2">
                  <input type="checkbox" name="attestation" value="yes" required className="mt-1" />
                  I checked this registration on the PMDC register myself, just now.
                </label>
              </>
            )}
            {decisionNeedsReason(decision) && (
              <div>
                <label htmlFor={`${decision}-reason`} className={label}>
                  {decision === "request_info" ? "What the applicant needs to fix (they will see this)" : "Reason (the applicant will see this)"}
                </label>
                <textarea id={`${decision}-reason`} name="reason" required minLength={5} rows={3} className={field} />
              </div>
            )}
            <SubmitButton
              className={`rounded-[var(--radius-sm)] px-4 py-2 text-sm font-semibold ${DECISION_COPY[decision].tone === "danger" ? "border border-danger/40 text-danger hover:bg-danger-surface" : "bg-accent text-accent-fg hover:bg-accent-hover"}`}
            >
              {DECISION_COPY[decision].label}
            </SubmitButton>
          </form>
        </SectionCard>
      ))}

      <SectionCard title="History">
        {detail.history.length === 0 ? (
          <p className="text-sm text-ink-3">No decisions yet.</p>
        ) : (
          <ol className="space-y-2 text-sm text-ink-2">
            {detail.history.map((h, i) => (
              <li key={i}>
                <span className="font-mono text-xs text-ink-3">{stamp(h.at)}</span> {h.decision.replace(/_/g, " ")}: {h.from_status ?? "—"} → {h.to_status}
                {h.reason && <span className="text-ink-3"> ({h.reason})</span>}
              </li>
            ))}
          </ol>
        )}
      </SectionCard>
    </div>
  );
}
