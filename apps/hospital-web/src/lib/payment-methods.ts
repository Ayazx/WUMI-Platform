/** Payment methods the billing RPCs accept, with the words the desk and the receipt show. */
export const PAYMENT_METHODS: Record<string, string> = {
  cash: "Cash", card: "Card", bank_transfer: "Bank transfer", wallet: "Mobile wallet", other: "Other",
};

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHODS[method] ?? method.replaceAll("_", " ");
}
