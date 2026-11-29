import type { PriceBadgeInfo, PriceBadgeLevel } from "@/types";

export const PRICE_BADGE_STYLES: Record<
  PriceBadgeLevel,
  { className: string; title: (badge: PriceBadgeInfo) => string }
> = {
  great: {
    className: "bg-emerald-100 text-emerald-800 border-emerald-200",
    title: (badge) =>
      badge.deltaPct <= -15
        ? `${Math.abs(badge.deltaPct)}% below the typical price`
        : "Among the lowest prices seen recently",
  },
  good: {
    className: "bg-green-50 text-green-800 border-green-200",
    title: (badge) => `${Math.abs(badge.deltaPct)}% below the typical price`,
  },
  typical: {
    className: "bg-slate-100 text-slate-700 border-slate-200",
    title: () => "About the typical price in this area",
  },
  high: {
    className: "bg-amber-50 text-amber-800 border-amber-200",
    title: (badge) => `${badge.deltaPct}% above the typical price`,
  },
};

export function formatUsd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return "";
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function receiptDisplayPrice(item: {
  unitPrice?: number | null;
  price?: number | null;
  quantity?: number;
  pricePerLb?: number | null;
}): { amount: number; suffix: string } | null {
  if (item.pricePerLb != null && Number.isFinite(item.pricePerLb)) {
    return { amount: item.pricePerLb, suffix: "/lb" };
  }
  if (item.unitPrice != null && Number.isFinite(item.unitPrice)) {
    return { amount: item.unitPrice, suffix: "" };
  }
  if (item.price != null && Number.isFinite(item.price)) {
    const qty = item.quantity && item.quantity > 1 ? item.quantity : 1;
    return { amount: qty > 1 ? item.price / qty : item.price, suffix: "" };
  }
  return null;
}

export function pantryPriceProductKey(barcode?: string | null): string | null {
  const value = (barcode || "").trim();
  if (!value) return null;
  if (value.toLowerCase().startsWith("plu:")) return value.toLowerCase();
  const digits = value.replace(/\D/g, "");
  if (digits.length === 4 || digits.length === 5) return `plu:${digits}`;
  if (digits.length >= 8) return digits.length === 12 ? digits : value;
  return null;
}
