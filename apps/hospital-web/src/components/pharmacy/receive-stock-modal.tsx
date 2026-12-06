"use client";

import { useRef, useState } from "react";
import { PackagePlus } from "lucide-react";
import { ModalSurface } from "@/components/ui/modal-surface";
import { SubmitButton } from "@/components/ui/submit-button";
import { controlClass, fieldClass, outlineButtonClass, primaryButtonClass } from "./copy";

type Product = { id: string; display: string };

/** Receives one supplier lot of one verified catalog product. */
export function ReceiveStockModal({
  action,
  products,
  requestId,
  minExpiry,
}: {
  action: (form: FormData) => Promise<void>;
  products: Product[];
  requestId: string;
  minExpiry: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLSelectElement>(null);

  return (
    <>
      <button ref={trigger} type="button" className={primaryButtonClass} onClick={() => setOpen(true)}>
        <span className="inline-flex items-center gap-2">
          <PackagePlus className="h-4 w-4" aria-hidden="true" />
          Receive stock
        </span>
      </button>
      {open && (
        <ModalSurface label="Receive stock" onClose={() => setOpen(false)} triggerRef={trigger} initialFocusRef={first}
          className="max-w-xl">
          <form action={action} className="space-y-4 p-5">
            <div>
              <h2 className="text-base font-semibold text-ink">Receive stock</h2>
              <p className="mt-1 text-sm text-ink-3">
                Only products from this market&apos;s current verified catalog can be received. Expired stock is refused.
              </p>
            </div>
            <input type="hidden" name="request" value={requestId} />
            <label className={fieldClass}>
              Product
              <select ref={first} name="product" required className={controlClass} defaultValue="">
                <option value="" disabled>Choose a verified product</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.display}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={fieldClass}>
                Lot number
                <input name="lot" required maxLength={80} className={controlClass} autoComplete="off" />
              </label>
              <label className={fieldClass}>
                Expiry date
                <input name="expiry" type="date" required min={minExpiry} className={controlClass} />
              </label>
              <label className={fieldClass}>
                Quantity received
                <input name="quantity" type="number" required min="1" max="10000000" step="1" className={`${controlClass} tabular-nums`} />
              </label>
              <label className={fieldClass}>
                Dispensing unit
                <input name="unit" required maxLength={50} defaultValue="tablet" className={controlClass} />
              </label>
            </div>
            <label className={fieldClass}>
              Supplier delivery reference
              <input name="supplier" required maxLength={120} className={controlClass} autoComplete="off" />
            </label>
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <button type="button" className={outlineButtonClass} onClick={() => setOpen(false)}>Cancel</button>
              <SubmitButton className={primaryButtonClass}>Record receipt</SubmitButton>
            </div>
          </form>
        </ModalSurface>
      )}
    </>
  );
}
