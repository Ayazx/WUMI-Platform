// One money format for every financial surface. PKR display always carries two decimals so a
// billing list cannot round 12,345.50 to 12,346 while the printable receipt shows the real amount.
export function formatMoney(amount, currency = "PKR") {
  const n = Number(amount);
  if (!Number.isFinite(n)) return `${currency} —`;
  return `${currency} ${n.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
