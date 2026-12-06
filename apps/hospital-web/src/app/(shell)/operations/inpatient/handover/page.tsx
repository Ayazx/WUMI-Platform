import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { HandoverCard, HandoverComposer, type HandoverData } from "@/components/inpatient/handover-panel";
import { disclosure, HospitalNav, StayPicker } from "@/components/inpatient/workstation-ui";
import { getWorkstation, hospitalContext, hospitalPaths } from "../workstation";

export const instant = false;

const confirmations: Record<string, string> = {
  sent: "Handover signed and sent to the receiving nurse.",
  acknowledged: "Handover acknowledged.", disputed: "Handover dispute recorded.",
};

export default async function HandoverPage({ searchParams }: { searchParams: Promise<{ stay?: string; done?: string }> }) {
  const context = await hospitalContext();
  const [work, query] = await Promise.all([getWorkstation(context), searchParams]);
  const stays = work?.stays.filter(item => item.can_handover) ?? [];
  const stay = stays.find(s => s.id === query.stay);
  const response = stay && context.facility ? await context.supabase.rpc("api_list_shift_handovers", {
    p_facility_id: context.facility.id, p_stay_id: stay.id,
  }) : null;
  const data = response?.error ? null : response?.data as HandoverData | null | undefined;

  return <div className="space-y-5">
    <PageHeader backHref={hospitalPaths.home} backLabel="Back to inpatient operations" title="Nursing handover" subtitle={context.facility?.name} />
    <HospitalNav work={work} current="handover" />
    {query.done && Object.hasOwn(confirmations, query.done) && <Banner>{confirmations[query.done]}</Banner>}
    {!work?.handover ? <Banner tone="warn">An active nursing assignment and a scoped handover grant are required.</Banner> :
      <StayPicker stays={stays} current={stay} section="handover" />}
    {query.stay && !data && <Banner tone="warn">This stay could not be opened. Select an active stay you are authorized to access.</Banner>}
    {stay && data && <>
      {!data.closed && <SectionCard title="Outgoing shift">
        <details><summary className={disclosure}>Start SBAR handover</summary><HandoverComposer stay={stay.id} nurses={data.nurses} /></details>
      </SectionCard>}
      <SectionCard title="Shift handover queue">
        {data.handovers.length ? <div className="grid gap-3">{data.handovers.map(item =>
          <HandoverCard key={item.id} stay={stay.id} item={item} data={data} />)}</div> :
          <p className="text-sm text-ink-2">No handovers assigned to you for this stay.</p>}
      </SectionCard>
    </>}
  </div>;
}
