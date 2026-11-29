"use client";

import type { PriceBadgeInfo } from "@/types";
import { PRICE_BADGE_STYLES } from "@/lib/price-badge";

export function PriceBadge({ badge, className = "" }: { badge: PriceBadgeInfo; className?: string }) {
  const style = PRICE_BADGE_STYLES[badge.level];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none ${style.className} ${className}`}
      title={style.title(badge)}
    >
      {badge.label}
    </span>
  );
}
