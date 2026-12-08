import { formatTimestamp } from "@/lib/clinic-time";
import { randomUUID } from "node:crypto";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { QueueViewLinks } from "@/components/queue-view-links";
import { ReceiveStockModal } from "@/components/pharmacy/receive-stock-modal";
import {
  controlClass, fieldClass, lotStatusLabels, movementLabels, outlineButtonClass, pharmacyConfirmations,
  pharmacyRefusal, returnReasons,
} from "@/components/pharmacy/copy";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { changePharmacyInventory } from "./actions";

export const instant = false;

type Lot = {
  id: string; product: string; lot_number: string; expiry_date: string; quantity_on_hand: number; unit: string;
  status: string; supplier_ref: string; recall_reference: string | null; is_return: boolean;
};
type Movement = { id: string; lot_number: string; kind: string; quantity_delta: number; created_at: string };
type Returnable = { dispense_id: string; lot_number: string; dispensed_qty: number; returned_qty: number; unit: string; recorded_at: string };
type ReturnRow = { id: string; quantity: number; reason_code: string; refund_amount: number; currency: string; recorded_at: string };
type Inventory = {
  ok: true; today: string; can_manage: boolean; catalog_status: "verified" | "unavailable";
  catalog: { authority: string; source_version: string; valid_until: string } | null;
  products: { id: string; display: string }[]; lots: Lot[]; movements: Movement[];
  returns: ReturnRow[]; returnable_dispenses: Returnable[];
};

const statusTone: Record<string, string> = {
  available: "border-success/35 bg-success-surface text-success",
  quarantined_recall: "border-danger/35 bg-danger-surface text-danger",
  quarantined_return: "border-warn/35 bg-warn-surface text-warn",
  expired: "border-danger/35 bg-danger-surface text-danger",
  depleted: "border-line-strong bg-raised text-ink-3",
};

function LotStatus({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${statusTone[status] ?? statusTone.depleted}`}>
      {lotStatusLabels[status] ?? status}
    </span>
  );
}

function day(value: string) {
  return value.slice(0, 10);
}

export default async function PharmacyInventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; err?: string; affected?: string }>;
}) {
  const { saved, err, affected } = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const result = facility ? await supabase.rpc("api_get_pharmacy_inventory", { p_facility_id: facility.id }) : null;
  const inventory = result?.data as Inventory | undefined;
  const ready = Boolean(facility && inventory?.ok && !result?.error);
  const affectedCount = Number(affected ?? 0);

  return (
    <div className="space-y-5">
      <PageHeader kicker="Pharmacy" title="Stock, lots and recalls" subtitle={facility?.name}
        backHref="/pharmacy" backLabel="Back to prescriptions" />
      <QueueViewLinks label="Pharmacy workspaces" views={[
        { href: "/pharmacy", label: "Prescriptions", selected: false },
        { href: "/pharmacy/inventory", label: "Stock and recalls", selected: true },
        { href: "/pharmacy/reconciliation", label: "Shift reconciliation", selected: false },
      ]} />
      {saved && Object.hasOwn(pharmacyConfirmations, saved) && <Banner>{pharmacyConfirmations[saved]}</Banner>}
      {saved === "recall" && affectedCount > 0 && (
        <Banner tone="warn">
          {affectedCount} {affectedCount === 1 ? "dispense was" : "dispenses were"} supplied from this lot. Follow up with each patient through the recall procedure.
        </Banner>
      )}
      {err && <Banner tone="danger">{pharmacyRefusal(err)}</Banner>}
      {!ready || !inventory || !facility ? (
        <Banner tone="warn">Choose a pharmacy where you hold a pharmacist role to view stock.</Banner>
      ) : (
        <>
          {inventory.catalog_status === "unavailable" ? (
            <Banner tone="warn">
              Receiving is unavailable: no verified product catalog snapshot is installed for this market. Stock can only be received against a verified registration source.
            </Banner>
          ) : inventory.catalog && (
            <p className="text-sm text-ink-3">
              Verified catalog: {inventory.catalog.authority} · version <span className="font-mono">{inventory.catalog.source_version}</span> · valid until {day(inventory.catalog.valid_until)}
            </p>
          )}

          <SectionCard title="Stock ledger" titleId="stock-ledger"
            description="Available lots nearest expiry first. Quarantined and expired lots can never be dispensed."
            action={inventory.can_manage && inventory.catalog_status === "verified" ? (
              <ReceiveStockModal action={changePharmacyInventory.bind(null, facility.id, "receive")}
                products={inventory.products} requestId={randomUUID()} minExpiry={inventory.today} />
            ) : undefined}>
            {inventory.lots.length === 0 ? <p className="text-sm text-ink-3">No stock lots are recorded at this pharmacy.</p> : (
              <ul className="divide-y divide-line">
                {inventory.lots.map((lot) => (
                  <li key={lot.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-ink">{lot.product}</p>
                        <p className="text-sm text-ink-3">
                          Lot <span className="font-mono">{lot.lot_number}</span> · Expiry <span className="font-mono">{lot.expiry_date}</span> · {lot.is_return ? "Patient return" : `Supplier ${lot.supplier_ref}`}
                          {lot.recall_reference && <> · Recall <span className="font-mono">{lot.recall_reference}</span></>}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold tabular-nums text-ink">{lot.quantity_on_hand} {lot.unit}</span>
                        <LotStatus status={lot.status} />
                      </div>
                    </div>
                    {inventory.can_manage && lot.status !== "quarantined_recall" && !lot.is_return && (
                      <form action={changePharmacyInventory.bind(null, facility.id, "recall")} className="flex flex-wrap items-end gap-3">
                        <input type="hidden" name="lot" value={lot.id} />
                        <input type="hidden" name="request" value={randomUUID()} />
                        <label className={fieldClass}>
                          Recall notice reference
                          <input name="reference" required minLength={3} maxLength={120} className={controlClass} autoComplete="off" />
                        </label>
                        <SubmitButton className={outlineButtonClass}>Quarantine for recall</SubmitButton>
                      </form>
                    )}
                    {inventory.can_manage && lot.quantity_on_hand > 0 && (lot.status !== "available" || lot.is_return) && (
                      <form action={changePharmacyInventory.bind(null, facility.id, "adjust")} className="flex flex-wrap items-end gap-3">
                        <input type="hidden" name="lot" value={lot.id} />
                        <input type="hidden" name="request" value={randomUUID()} />
                        <input type="hidden" name="delta" value={-lot.quantity_on_hand} />
                        <label className={fieldClass}>
                          Disposal record
                          <input name="reason" required minLength={5} maxLength={600} className={controlClass} autoComplete="off" />
                        </label>
                        <SubmitButton className={outlineButtonClass}>Record disposal of {lot.quantity_on_hand} {lot.unit}</SubmitButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Returns and refunds" titleId="returns"
            description="Returned patient medicines are quarantined and never placed back on sale.">
            {inventory.returnable_dispenses.length === 0 ? <p className="text-sm text-ink-3">No lot-tracked dispenses are open for return.</p> : (
              <ul className="divide-y divide-line">
                {inventory.returnable_dispenses.map((row) => (
                  <li key={row.dispense_id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                    <p className="text-sm text-ink">
                      Dispense <span className="font-mono">{row.dispense_id.slice(0, 8)}</span> · Lot <span className="font-mono">{row.lot_number}</span> ·{" "}
                      <span className="tabular-nums">{row.dispensed_qty - row.returned_qty} of {row.dispensed_qty} {row.unit}</span> returnable · {day(row.recorded_at)}
                    </p>
                    {inventory.can_manage && (
                      <form action={changePharmacyInventory.bind(null, facility.id, "return")} className="grid gap-3 sm:grid-cols-5 sm:items-end">
                        <input type="hidden" name="dispense" value={row.dispense_id} />
                        <input type="hidden" name="request" value={randomUUID()} />
                        <label className={fieldClass}>Quantity
                          <input name="quantity" type="number" required min="1" max={row.dispensed_qty - row.returned_qty} className={`${controlClass} tabular-nums`} />
                        </label>
                        <label className={`${fieldClass} sm:col-span-2`}>Reason
                          <select name="reason" required className={controlClass} defaultValue="patient_declined">
                            {Object.entries(returnReasons).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                          </select>
                        </label>
                        <label className={fieldClass}>Refund (PKR)
                          <input name="refund" type="number" min="0" max="99999999" step="0.01" defaultValue="0" className={`${controlClass} tabular-nums`} />
                          <input type="hidden" name="currency" value="PKR" />
                        </label>
                        <SubmitButton className={outlineButtonClass}>Record return</SubmitButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {inventory.returns.length > 0 && (
              <ul className="mt-4 divide-y divide-line border-t border-line pt-2 text-sm">
                {inventory.returns.map((row) => (
                  <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>{returnReasons[row.reason_code] ?? row.reason_code} · <span className="tabular-nums">{row.quantity}</span> returned</span>
                    <span className="tabular-nums text-ink-3">{row.currency} {Number(row.refund_amount).toFixed(2)} · {day(row.recorded_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Recent movements" titleId="movements" description="The append-only ledger behind every balance.">
            {inventory.movements.length === 0 ? <p className="text-sm text-ink-3">No movements recorded yet.</p> : (
              <ul className="divide-y divide-line text-sm">
                {inventory.movements.map((move) => (
                  <li key={move.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>{movementLabels[move.kind] ?? move.kind} · Lot <span className="font-mono">{move.lot_number}</span></span>
                    <span className="font-mono tabular-nums text-ink-3">{move.quantity_delta > 0 ? "+" : ""}{move.quantity_delta} · {formatTimestamp(move.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
