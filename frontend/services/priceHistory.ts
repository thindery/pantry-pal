import type { PriceHistory, ScanResult } from "@/types";
import { fetchApi } from "@/services/apiService";
import { WEEKLY_ADS_ZIP_KEY } from "@/services/weekly-ads";
import { getProfile } from "@/services/profile";

function unwrap<T>(payload: unknown): T {
  if (payload != null && typeof payload === "object" && "data" in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export function savedFallbackZip(): string | null {
  try {
    const value = localStorage.getItem(WEEKLY_ADS_ZIP_KEY);
    const digits = (value || "").replace(/\D/g, "").slice(0, 5);
    return digits.length === 5 ? digits : null;
  } catch {
    return null;
  }
}

export async function preferredComparisonZip(): Promise<string | null> {
  try {
    const profile = await getProfile();
    if (profile.zip) return profile.zip;
  } catch {
    // Fall through to the weekly-ads ZIP.
  }
  return savedFallbackZip();
}

export async function recordPriceObservations(payload: {
  items: ScanResult[];
  store?: string | null;
  storeZip?: string | null;
  storeAddress?: string | null;
  fallbackZip?: string | null;
  receiptDate?: string | null;
}): Promise<{ recorded: number; deduped: number; skipped: number }> {
  const body = await fetchApi<unknown>("/api/price-history/observations", {
    method: "POST",
    body: JSON.stringify({
      items: payload.items,
      store: payload.store ?? undefined,
      storeZip: payload.storeZip ?? undefined,
      storeAddress: payload.storeAddress ?? undefined,
      fallbackZip: payload.fallbackZip ?? undefined,
      receiptDate: payload.receiptDate ?? undefined,
    }),
  });
  return unwrap(body);
}

export async function getPriceHistory(
  productKey: string,
  options?: { comparePrice?: number; zip?: string | null },
): Promise<PriceHistory> {
  const params = new URLSearchParams({ productKey });
  if (options?.comparePrice != null) params.set("comparePrice", String(options.comparePrice));
  if (options?.zip) params.set("zip", options.zip);
  const body = await fetchApi<unknown>(`/api/price-history?${params.toString()}`);
  return unwrap<PriceHistory>(body);
}
