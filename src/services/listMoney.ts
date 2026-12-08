import type { NudgeListItem } from "../types/nudge";

/** Sum only rows that have a price. Missing prices are not zero and are not spending. */
export function listPriceTotal(items: NudgeListItem[]): {
  totalMinor: number | null;
  pricedCount: number;
  unpricedCount: number;
} {
  const active = items.filter((item) => item.status !== "cancelled");
  const priced = active.filter((item) => item.priceMinor != null && Number.isInteger(item.priceMinor));
  if (!priced.length) {
    return { totalMinor: null, pricedCount: 0, unpricedCount: active.length };
  }
  const totalMinor = priced.reduce((sum, item) => {
    const quantity = item.quantity != null && item.quantity > 0 ? item.quantity : 1;
    return sum + (item.priceMinor ?? 0) * quantity;
  }, 0);
  return {
    totalMinor,
    pricedCount: priced.length,
    unpricedCount: active.length - priced.length
  };
}
