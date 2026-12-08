import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { formatMoney } from "@/lib/money.mjs";
import { createServerSupabase } from "@/lib/supabase/server";
import { saveServicePrice } from "./actions";

export const instant = false;

type Price = { id: string; code: string; display: string; category: string; unit_price: number; currency: string; active: boolean };

const CATEGORIES = [
  ["consultation", "Consultation"], ["procedure", "Procedure"], ["lab", "Lab test"], ["pharmacy", "Pharmacy"], ["other", "Other"],
] as const;
const DONE: Record<string, string> = {
  added: "The service was added to the price list.",
  updated: "The price was saved. Invoices already issued keep their old amounts.",
  retired: "The service was retired. It no longer appears when adding a charge.",
};
const input = "w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink";
const label = "grid min-w-0 gap-1.5 text-xs font-medium text-ink-2";
const button = "rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-sm font-semibold text-ink hover:bg-hover";

function Fields({ item }: { item?: Price }) {
  return (
    <>
      <label className={label}>Code
        <input name="code" required defaultValue={item?.code} placeholder="CONSULT-OPD" maxLength={40} className={`${input} font-mono uppercase`} />
      </label>
      <label className={label}>Service name
        <input name="display" required defaultValue={item?.display} placeholder="Outpatient consultation" maxLength={120} className={input} />
      </label>
      <label className={label}>Category
        <select name="category" defaultValue={item?.category ?? "consultation"} className={input}>
          {CATEGORIES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </label>
      <label className={label}>Price (PKR)
        <input name="price" required inputMode="decimal" defaultValue={item ? String(item.unit_price) : ""} placeholder="1500" className={`${input} tabular-nums`} />
      </label>
    </>
  );
}

export default async function PriceListPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; row?: string }> }) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) return <EmptyState title="Choose a facility" description="Choose an active facility to see its price list." />;
  const { data, error } = await supabase.rpc("api_list_service_prices", { p_organization_id: facility.organization_id });
  const prices = Array.isArray(data) ? (data as Price[]) : [];
  const active = prices.filter((p) => p.active);
  const retired = prices.filter((p) => !p.active);

  return (
    <div className="space-y-6">
      <PageHeader backHref="/billing" kicker="Billing" title="Price list" subtitle={`${facility.name} · The services and prices staff choose from when adding a charge to an invoice.`} />
      {sp.ok && DONE[sp.ok] && <Banner>{DONE[sp.ok]}</Banner>}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {error ? (
        <Banner tone="warn">{refusal(error.message)}</Banner>
      ) : (
        <>
          <SectionCard title="Add a service">
            <form action={saveServicePrice} className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
              <input type="hidden" name="facilityId" value={facility.organization_id} />
              <Fields />
              <SubmitButton className={button}>Add service</SubmitButton>
            </form>
          </SectionCard>
          <SectionCard title={`Current prices · ${active.length}`}>
            {active.length === 0 ? (
              <p className="p-5 text-sm text-ink-3">No services yet. Add the first one above.</p>
            ) : (
              <ul className="divide-y divide-line">
                {active.map((item) => (
                  <li key={item.id} className="p-5">
                    <details>
                      <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-2 [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0">
                          <span className="font-semibold text-ink">{item.display}</span>
                          <span className="ml-2 font-mono text-xs text-ink-3">{item.code}</span>
                          <span className="ml-2 text-xs text-ink-3">{CATEGORIES.find(([v]) => v === item.category)?.[1]}</span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-ink">{formatMoney(item.unit_price, item.currency)} <span className="ml-2 text-xs font-sans font-normal text-accent-ink">Edit</span></span>
                      </summary>
                      <form action={saveServicePrice} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
                        <input type="hidden" name="facilityId" value={facility.organization_id} />
                        <input type="hidden" name="id" value={item.id} />
                        <Fields item={item} />
                        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                          <SubmitButton className={button}>Save price</SubmitButton>
                          <SubmitButton className={`${button} text-danger`} name="active" value="off">Retire service</SubmitButton>
                        </div>
                      </form>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
          {retired.length > 0 && (
            <SectionCard title={`Retired · ${retired.length}`}>
              <ul className="divide-y divide-line">
                {retired.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <span className="min-w-0 text-ink-3">{item.display} <span className="ml-2 font-mono text-xs">{item.code}</span> · {formatMoney(item.unit_price, item.currency)}</span>
                    <form action={saveServicePrice}>
                      <input type="hidden" name="facilityId" value={facility.organization_id} />
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="code" value={item.code} />
                      <input type="hidden" name="display" value={item.display} />
                      <input type="hidden" name="category" value={item.category} />
                      <input type="hidden" name="price" value={String(item.unit_price)} />
                      <SubmitButton className={button}>Bring back</SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}
