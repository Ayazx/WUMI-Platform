import { formatTimestamp } from "@/lib/clinic-time";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { completeFollowUp, createFollowUp, resolveHandoff } from "./actions";

export const instant = false;

type ChannelReadiness = {
  channel: "whatsapp" | "voice";
  sender_verified: boolean;
  consent_template_approved: boolean;
  calling_api_entitled: boolean;
  enabled: boolean;
  updated_at: string | null;
};

type ReadinessPayload = {
  ok: boolean;
  channels: ChannelReadiness[];
  open_handoffs: number;
  overdue_tasks: number;
};

type HandoffItem = {
  id: string;
  channel: string;
  reason_code: string;
  caller_ref_hash: string;
  status: string;
  version: number;
  resolution_note: string | null;
  created_at: string;
};

type FollowUpTask = {
  id: string;
  source_type: string;
  title: string;
  due_at: string;
  overdue: boolean;
  status: string;
  closure_note: string | null;
};

type QueuePayload = {
  ok: boolean;
  handoffs: HandoffItem[];
  tasks: FollowUpTask[];
};

const control =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";
const primaryButton =
  "w-fit rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover";
const outlineButton =
  "w-fit rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink";
const field = "grid min-w-0 gap-1 text-sm font-medium text-ink-2";

const errorCopy: Record<string, string> = {
  not_authorized: "Your active facility role does not allow managing communications handoffs.",
  invalid_argument: "Check all required fields before submitting.",
  note_required: "Enter a resolution or escalation note of at least 5 characters.",
  conflict: "This handoff item was updated by another staff member. Reload and review.",
  handoff_already_resolved: "This handoff item is already resolved.",
  rate_limited: "Too many updates in a short window. Wait briefly and retry.",
};

const successCopy: Record<string, string> = {
  handoff: "Handoff status updated.",
  task_created: "Closed-loop follow-up task created.",
  task_closed: "Follow-up task updated.",
};

function fmtUtc(value: string | null) {
  return value ? formatTimestamp(value) : "—";
}

export default async function OperationsCommunicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const supabase = await createServerSupabase();
  const [facility, query] = await Promise.all([selectedFacility(supabase), searchParams]);

  const [readinessRes, queueRes] = facility
    ? await Promise.all([
        supabase.rpc("api_get_facility_comms_readiness", { p_facility_id: facility.id }),
        supabase.rpc("api_list_comms_handoff_queue", { p_facility_id: facility.id, p_limit: 50 }),
      ])
    : [null, null];

  const readiness = readinessRes && !readinessRes.error ? (readinessRes.data as ReadinessPayload) : null;
  const queue = queueRes && !queueRes.error ? (queueRes.data as QueuePayload) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        backHref="/operations"
        backLabel="Back to operations"
        title="Communications readiness & closed-loop handoffs"
        subtitle={facility?.name}
      />

      {query.err && (
        <Banner tone="warn">
          {errorCopy[query.err] ?? "The communications update could not be confirmed."}
        </Banner>
      )}
      {query.ok && successCopy[query.ok] && (
        <Banner tone="success">{successCopy[query.ok]}</Banner>
      )}

      {!readiness ? (
        <Banner tone="warn">
          Select an active facility with communications management access to inspect channel
          readiness and handoffs.
        </Banner>
      ) : (
        <>
          <SectionCard
            title="Production channel posture (fail-closed)"
            description="External WhatsApp and Voice channels remain disabled until sender verification, consent templates, and Calling API entitlements are confirmed."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {readiness.channels.map((ch) => (
                <div
                  key={ch.channel}
                  className="rounded-[var(--radius-md)] border border-line bg-raised p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-ink">
                      {ch.channel}
                    </h3>
                    <span className="rounded-full border border-line-strong px-2.5 py-0.5 text-xs font-medium text-ink-2">
                      {ch.enabled ? "Live" : "Disabled (Fail-Closed)"}
                    </span>
                  </div>
                  <ul className="space-y-1 text-xs text-ink-2">
                    <li>Sender verified: {ch.sender_verified ? "Yes" : "Pending"}</li>
                    <li>Consent template approved: {ch.consent_template_approved ? "Yes" : "Pending"}</li>
                    {ch.channel === "voice" && (
                      <li>Meta Calling API entitled: {ch.calling_api_entitled ? "Yes" : "Pending"}</li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title={`Staffed handoff queue (${readiness.open_handoffs} open)`}
            description="Missed calls, poor-audio transfers, and expired 24-hour messaging windows requiring human follow-through."
          >
            {!queue?.handoffs.length ? (
              <p className="text-sm text-ink-2">No communications handoffs in the queue.</p>
            ) : (
              <div className="space-y-3">
                {queue.handoffs.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[var(--radius-md)] border border-line bg-raised p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-ink">
                        {item.channel.toUpperCase()} · {item.reason_code.replaceAll("_", " ")}
                      </div>
                      <span className="text-xs text-ink-2">
                        Status: {item.status} · {fmtUtc(item.created_at)}
                      </span>
                    </div>
                    {item.resolution_note && (
                      <p className="text-xs text-ink-2">Note: {item.resolution_note}</p>
                    )}
                    {item.status !== "resolved" && (
                      <form action={resolveHandoff} className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                        <input type="hidden" name="handoffId" value={item.id} />
                        <input type="hidden" name="version" value={item.version} />
                        <input
                          className={control}
                          name="note"
                          placeholder="Callback outcome or escalation reason (min 5 chars)"
                          maxLength={2000}
                        />
                        <SubmitButton className={outlineButton} name="action" value="claim">
                          Claim
                        </SubmitButton>
                        <SubmitButton className={primaryButton} name="action" value="resolve">
                          Resolve
                        </SubmitButton>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title={`Closed-loop operational follow-ups (${readiness.overdue_tasks} overdue)`}
            description="Track follow-up assignments from consultation notes, dental recalls, lab alerts, referrals, and downtime reconciliation."
          >
            <form action={createFollowUp} className="grid gap-3 pb-4 border-b border-line sm:grid-cols-[1fr_2fr_1fr_auto] items-end">
              <input type="hidden" name="requestId" value={crypto.randomUUID()} />
              <label className={field}>
                Source
                <select name="sourceType" className={control} required defaultValue="consultation_note">
                  <option value="consultation_note">Consultation note</option>
                  <option value="dental_recall">Dental recall</option>
                  <option value="lab_followup">Lab follow-up</option>
                  <option value="referral">Referral</option>
                  <option value="downtime_reconcile">Downtime reconcile</option>
                </select>
              </label>
              <label className={field}>
                Assignment title
                <input
                  className={control}
                  name="title"
                  required
                  minLength={3}
                  maxLength={160}
                  placeholder="Confirm patient booked follow-up lab draw"
                />
              </label>
              <label className={field}>
                Due (clinic time)
                <input className={control} type="datetime-local" name="dueAt" required />
              </label>
              <SubmitButton className={primaryButton}>Add task</SubmitButton>
            </form>

            <div className="pt-4 space-y-3">
              {!queue?.tasks.length ? (
                <p className="text-sm text-ink-2">No operational follow-up tasks recorded.</p>
              ) : (
                queue.tasks.map((task) => (
                  <div
                    key={task.id}
                    className="rounded-[var(--radius-md)] border border-line bg-raised p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-ink">{task.title}</div>
                      <span className="text-xs text-ink-2">
                        {task.source_type.replaceAll("_", " ")} · Due {fmtUtc(task.due_at)} ·{" "}
                        {task.overdue ? "OVERDUE" : task.status}
                      </span>
                    </div>
                    {task.closure_note && (
                      <p className="text-xs text-ink-2">Closure: {task.closure_note}</p>
                    )}
                    {task.status === "open" && (
                      <form action={completeFollowUp} className="grid gap-2 sm:grid-cols-[1fr_auto]">
                        <input type="hidden" name="taskId" value={task.id} />
                        <input type="hidden" name="status" value="completed" />
                        <input
                          className={control}
                          name="closureNote"
                          required
                          minLength={5}
                          maxLength={2000}
                          placeholder="Document verified completion outcome"
                        />
                        <SubmitButton className={primaryButton}>Complete</SubmitButton>
                      </form>
                    )}
                  </div>
                ))
              )}
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
