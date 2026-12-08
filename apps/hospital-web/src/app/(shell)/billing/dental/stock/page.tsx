import { formatDay } from "@/lib/clinic-time";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";
import { formatMoney } from "@/lib/money.mjs";
import { dentalStageButton, dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { changeDentalStock } from "./actions";

export const instant = false;

// "box" -> "boxes", not "boxs".
const unitLabel = (unit: string, n: number) => (n === 1 ? unit : /(x|s|ch|sh)$/.test(unit) ? `${unit}es` : `${unit}s`);
type Item = { id: string; sku: string; label: string; unit: string; reorder_point: number; available: number };
type Lot = { id: string; batch: string; expires_on: string | null; quantity: number; remaining: number; label: string; unit: string };
type Purchase = {
  id: string; order_ref: string; supplier: string; label: string; quantity: number; received_quantity: number;
  unit_cost: number; status: "ordered" | "part_received" | "received" | "cancelled";
};
type Usage = { id: string; quantity: number; purpose: string; batch: string; label: string; recorded_at: string };
type Receipt = { id: string; receipt_ref: string; batch: string; quantity: number; unit_cost: number; received_at: string; order_ref: string; supplier: string; label: string };
type Expense = { id: string; category: string; vendor: string; receipt_ref: string; expense_on: string; amount: number };

type Stock = {
  ok: true; can_manage: boolean; today: string; currency: string;
  items: Item[]; lots: Lot[]; usage: Usage[]; purchases?: Purchase[]; receipts?: Receipt[]; expenses?: Expense[];
  month_procurement?: number; month_expenses?: number;
};

const input = "min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink";
const label = "grid min-w-0 gap-1.5 text-sm font-medium text-ink-2";
const fields = "grid gap-3 sm:grid-cols-2";
const options = {
  purpose: { procedure: "Procedure", sterilization: "Sterilization", damaged: "Damaged", expired: "Expired", other: "Other operating use" },
  category: { external_lab: "External lab", maintenance: "Maintenance", rent: "Rent", utilities: "Utilities", other: "Other operating expense" },
  status: { ordered: "Ordered", part_received: "Part received", received: "Received", cancelled: "Cancelled" },
};
const confirmations: Record<string, string> = {
  item: "The stock item was saved.", purchase: "The purchase order was recorded.",
  cancel: "The purchase order was cancelled.", receive: "The receipt and stock lot were recorded.",
  consume: "The stock movement was recorded.", expense: "The expense was recorded.",
};
const refusals: Record<string, string> = {
  facility_changed: "The selected facility changed. Review the new facility before continuing.",
  not_authorized: "Your current role cannot make this inventory change.",
  dental_not_enabled: "Dental operations are disabled for this facility.",
  facility_frozen: "This facility is frozen. Inventory changes are paused.",
  rate_limited: "Please wait before submitting more inventory changes.",
  stock_item_exists: "That SKU already identifies an item with different details.",
  purchase_reference_exists: "That order reference already identifies a different purchase.",
  purchase_has_receipts: "This order already has a receipt. Its receiving history remains available.",
  purchase_quantity_unavailable: "The order is cancelled or has fewer outstanding units.",
  receipt_reference_conflict: "The receipt or request already identifies different lot details.",
  expired_stock: "Expired stock cannot be received or issued for clinical use.",
  stock_request_conflict: "This stock request was already used for a different movement.",
  stock_not_expired: "This lot is still within its recorded expiry date.",
  insufficient_stock: "This lot does not have enough units. Review the updated balance.",
  expense_reference_conflict: "That vendor receipt is already recorded with different expense details.",
};

export default async function DentalStockPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const { saved, err } = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const result = facility ? await supabase.rpc("api_get_dental_stock", { p_organization_id: facility.id }) : null;
  const stock = result?.data as Stock | undefined;

  return (
    <div className="space-y-5">
      <PageHeader title="Dental inventory" subtitle={facility?.name} backHref="/schedule/dental" backLabel="Back to dental scheduling" />
      {saved && Object.hasOwn(confirmations, saved) && <Banner>{confirmations[saved]}</Banner>}
      {err && <Banner tone="warn">{Object.hasOwn(refusals, err) ? refusals[err] : "Wumi could not save this change. Review the inputs and try again."}</Banner>}
      {!facility || !stock?.ok || result?.error ? (
        <Banner tone="warn">Choose a dental-enabled facility where you have stock access.</Banner>
      ) : (
        <>
          {stock.can_manage && (
            <div className="grid gap-4 sm:grid-cols-2">
              <SectionCard title="Materials received this month">
                <p className="text-2xl font-semibold">{formatMoney(stock.month_procurement ?? 0, stock.currency)}</p>
                <p className="mt-1 text-sm text-ink-3">At recorded purchase cost.</p>
              </SectionCard>
              <SectionCard title="Other expenses this month">
                <p className="text-2xl font-semibold">{formatMoney(stock.month_expenses ?? 0, stock.currency)}</p>
                <p className="mt-1 text-sm text-ink-3">From recorded vendor receipts.</p>
              </SectionCard>
            </div>
          )}
          <SectionCard title="Materials" description="Available quantity excludes expired lots. The list shows up to 100 items.">
            {stock.items.length === 0 ? <p>No materials have been registered.</p> : (
              <ul className="divide-y divide-line">
                {stock.items.map(item => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span><strong>{item.label}</strong><span className="ml-2 text-sm text-ink-3">{item.sku}</span></span>
                    <span className="text-sm">{item.available} {unitLabel(item.unit, item.available)} available
                      {item.available <= item.reorder_point && <strong className="ml-2 text-warn">Reorder</strong>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {stock.can_manage && (
              <form action={changeDentalStock.bind(null, facility.id, "item")} className="mt-4 space-y-3 border-t border-line pt-4">
                <h3 className="font-semibold">Register a material</h3>
                <div className={fields}>
                  <label className={label}>Item name<input name="label" className={input} required maxLength={120} /></label>
                  <label className={label}>Stock code<input name="sku" className={input} required maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{0,39}" /></label>
                  <label className={label}>Unit<select name="unit" className={input}>
                    {["piece", "pack", "box", "kit", "bottle", "cartridge"].map(unit => <option key={unit} value={unit}>{unit[0].toUpperCase() + unit.slice(1)}</option>)}
                  </select></label>
                  <label className={label}>Reorder threshold<input name="reorder" className={input} type="number" required min="0" max="1000000" defaultValue="0" /></label>
                </div>
                <SubmitButton className={dentalStageButton}>Save material</SubmitButton>
              </form>
            )}
          </SectionCard>

          <SectionCard title="Stock lots" description="Record clinical use or removal from stock. Lots nearest expiry appear first, up to 100.">
            {stock.lots.length === 0 ? <p>No stock lots have a remaining balance.</p> : (
              <ul className="divide-y divide-line">
                {stock.lots.map(lot => {
                  const expired = lot.expires_on !== null && lot.expires_on < stock.today;
                  return (
                    <li key={lot.id} className="space-y-3 py-4">
                      <div>
                        <p className="font-semibold">{lot.label} · Batch {lot.batch}</p>
                        <p className="text-sm text-ink-3">{lot.remaining} of {lot.quantity} {unitLabel(lot.unit, lot.quantity)} remain · {lot.expires_on ? `Expiry ${lot.expires_on}` : "No recorded expiry"}</p>
                        {expired && <p className="text-sm font-semibold text-warn">Expired</p>}
                      </div>
                      <form action={changeDentalStock.bind(null, facility.id, "consume")} className="flex flex-wrap items-end gap-3">
                        <input type="hidden" name="lot" value={lot.id} />
                        <input type="hidden" name="request" value={randomUUID()} />
                        <label className={label}>Quantity<input name="quantity" type="number" min="1" max={lot.remaining} required className={input} /></label>
                        <label className={label}>Movement purpose<select name="purpose" className={input}>
                          {Object.entries(options.purpose).filter(([key]) => expired ? key === "expired" || key === "damaged" : key !== "expired").map(([key, display]) => <option key={key} value={key}>{display}</option>)}
                        </select></label>
                        <SubmitButton className={dentalStageButton}>Record stock movement</SubmitButton>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Recent usage">
            {stock.usage.length === 0 ? <p>No usage recorded.</p> : (
              <ul className="divide-y divide-line">
                {stock.usage.map(usage => (
                  <li key={usage.id} className="py-2 text-sm">
                    {usage.label} · Batch {usage.batch} · {usage.quantity} · {options.purpose[usage.purpose as keyof typeof options.purpose]} · {formatDay(usage.recorded_at)}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {stock.can_manage && (
            <>
              <SectionCard title="Purchase orders" description="Record one material per order reference. Receive quantities in batches as they arrive.">
                {stock.items.length > 0 && (
                  <form action={changeDentalStock.bind(null, facility.id, "purchase")} className="space-y-3">
                    <div className={fields}>
                      <label className={label}>Material<select name="item" className={input}>{stock.items.map(item => <option key={item.id} value={item.id}>{item.label} · {item.sku}</option>)}</select></label>
                      <label className={label}>Supplier<input name="supplier" className={input} required maxLength={120} /></label>
                      <label className={label}>Order reference<input name="order" className={input} required maxLength={80} /></label>
                      <label className={label}>Order quantity<input name="quantity" className={input} type="number" min="1" max="1000000" required /></label>
                      <label className={label}>Unit cost (PKR)<input name="cost" className={input} type="number" min="0" max="99999999" step="0.01" required /></label>
                    </div>
                    <SubmitButton className={dentalStageButton}>Record purchase order</SubmitButton>
                  </form>
                )}
                {(stock.purchases ?? []).length === 0 ? <p className="mt-3 text-sm text-ink-3">No purchase orders recorded.</p> : (
                  <ul className="mt-4 divide-y divide-line border-t border-line">
                    {(stock.purchases ?? []).map(order => (
                      <li key={order.id} className="space-y-3 py-4">
                        <p className="font-semibold">{order.label} · {order.order_ref}</p>
                        <p className="text-sm text-ink-3">{order.supplier} · {options.status[order.status]} · {order.received_quantity}/{order.quantity} units · {formatMoney(order.unit_cost, stock.currency)} per unit</p>
                        {(order.status === "ordered" || order.status === "part_received") && (
                          <form action={changeDentalStock.bind(null, facility.id, "receive")} className="space-y-3">
                            <input type="hidden" name="purchase" value={order.id} />
                            <input type="hidden" name="request" value={randomUUID()} />
                            <div className={fields}>
                              <label className={label}>Batch<input name="batch" className={input} required maxLength={80} /></label>
                              <label className={label}>Receipt reference<input name="receipt" className={input} required maxLength={80} /></label>
                              <label className={label}>Expiry date<input name="expiry" className={input} type="date" min={stock.today} /></label>
                              <label className={label}>Received quantity<input name="quantity" className={input} type="number" min="1" max={order.quantity - order.received_quantity} required /></label>
                            </div>
                            <SubmitButton className={dentalStageButton}>Receive stock</SubmitButton>
                          </form>
                        )}
                        {order.status === "ordered" && (
                          <form action={changeDentalStock.bind(null, facility.id, "cancel")}>
                            <input type="hidden" name="purchase" value={order.id} />
                            <SubmitButton className={dentalStageButton}>Cancel unreceived order</SubmitButton>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
              <SectionCard title="Recent receipts">
                {(stock.receipts ?? []).length === 0 ? <p>No stock receipts recorded.</p> : (
                  <ul className="divide-y divide-line">
                    {(stock.receipts ?? []).map(receipt => (
                      <li key={receipt.id} className="py-2 text-sm">
                        <p className="font-semibold">{receipt.label} · Batch {receipt.batch} · {formatMoney(receipt.quantity * receipt.unit_cost, stock.currency)}</p>
                        <p className="text-ink-3">Receipt {receipt.receipt_ref} · Order {receipt.order_ref} · {receipt.supplier} · {formatDay(receipt.received_at)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
              <SectionCard title="Operating expenses">
                <form action={changeDentalStock.bind(null, facility.id, "expense")} className="space-y-3">
                  <div className={fields}>
                    <label className={label}>Expense category<select name="category" className={input}>{Object.entries(options.category).map(([key, display]) => <option key={key} value={key}>{display}</option>)}</select></label>
                    <label className={label}>Vendor<input name="vendor" className={input} required maxLength={120} /></label>
                    <label className={label}>Expense receipt reference<input name="receipt" className={input} required maxLength={80} /></label>
                    <label className={label}>Expense date<input name="date" className={input} type="date" max={stock.today} defaultValue={stock.today} required /></label>
                    <label className={label}>Expense amount (PKR)<input name="amount" className={input} type="number" min="0.01" max="9999999999.99" step="0.01" required /></label>
                  </div>
                  <SubmitButton className={dentalStageButton}>Record expense</SubmitButton>
                </form>
                {(stock.expenses ?? []).length > 0 && (
                  <ul className="mt-4 divide-y divide-line border-t border-line">
                    {(stock.expenses ?? []).map(expense => (
                      <li key={expense.id} className="py-2 text-sm">
                        <p className="font-semibold">{expense.vendor} · {formatMoney(expense.amount, stock.currency)}</p>
                        <p className="text-ink-3">{options.category[expense.category as keyof typeof options.category]} · Receipt {expense.receipt_ref} · {expense.expense_on}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </>
          )}
        </>
      )}
    </div>
  );
}
