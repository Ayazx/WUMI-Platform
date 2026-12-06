import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Escalations } from "@/components/inpatient/escalations";
import { MarPanel, type MarData, ReconciliationPanel } from "@/components/inpatient/mar-panel";
import { HospitalNav, StayPicker } from "@/components/inpatient/workstation-ui";
import { getWorkstation, hospitalContext, hospitalPaths } from "../workstation";

export const instant = false;

const confirmations: Record<string, string> = {
  recorded: "Medication outcome recorded.", scheduled: "Dose scheduled.",
  cancelled: "Dose schedule cancelled.", reconciled: "Medication reconciliation signed.",
  escalation: "Consult or transfer milestone saved.",
};

export default async function MarPage({ searchParams }: { searchParams: Promise<{ stay?: string; done?: string }> }) {
  const context = await hospitalContext();
  const [work, query] = await Promise.all([getWorkstation(context), searchParams]);
  const stays = work?.stays.filter(item => item.can_mar || item.can_discharge_review || item.can_transfer) ?? [];
  const selected = stays.find(s => s.id === query.stay);
  const response = selected && context.facility ? await context.supabase.rpc("api_list_stay_mar", {
    p_facility_id: context.facility.id, p_stay_id: selected.id,
  }) : null;
  const data = response?.error ? null : response?.data as MarData | null | undefined;

  return <div className="space-y-5">
    <PageHeader backHref={hospitalPaths.home} backLabel="Back to inpatient operations" title="MAR and discharge" subtitle={context.facility?.name} />
    <HospitalNav work={work} current="mar" />
    {query.done && Object.hasOwn(confirmations, query.done) && <Banner>{confirmations[query.done]}</Banner>}
    {!work || !(work.mar || work.operate || work.transfer) ? <Banner tone="warn">Select a verified hospital and sign in with an authorized clinical role.</Banner> :
      <StayPicker stays={stays} current={selected} section="mar" />}
    {query.stay && !data && <Banner tone="warn">This stay could not be opened. Select an active stay you are authorized to access.</Banner>}
    {selected && data && <>
      {data.can_mar && <MarPanel stay={selected} data={data} />}
      {data.operate && <ReconciliationPanel stay={selected} data={data} />}
      {data.can_transfer && <SectionCard title="Deterioration and external transfer">
        <Escalations target={{ stayId: selected.id }} items={data.escalations ?? []} open={!data.closed} />
      </SectionCard>}
    </>}
  </div>;
}
