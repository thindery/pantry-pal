"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PriceHistory } from "@/types";
import { PriceBadge } from "@/components/dashboard/PriceBadge";
import { formatUsd, pantryPriceProductKey } from "@/lib/price-badge";
import { getPriceHistory, preferredComparisonZip } from "@/services/priceHistory";
import { useSubscription } from "@/services/subscription";
import { PRO_PLAN_NAME } from "@/lib/site-content";
import { useRouter } from "next/navigation";

type ChartRow = {
  weekStart: string;
  label: string;
  area?: number;
  national?: number;
  mine?: number;
};

function weekLabel(weekStart: string): string {
  const date = new Date(`${weekStart}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return weekStart;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function toChartRows(history: PriceHistory): ChartRow[] {
  const mineByWeek = new Map<string, number[]>();
  for (const point of history.mine) {
    const day = new Date(`${point.observedAt}T00:00:00Z`);
    if (Number.isNaN(day.getTime())) continue;
    const weekday = (day.getUTCDay() + 6) % 7;
    const start = new Date(day);
    start.setUTCDate(day.getUTCDate() - weekday);
    const key = start.toISOString().slice(0, 10);
    const list = mineByWeek.get(key) ?? [];
    list.push(point.unitPrice);
    mineByWeek.set(key, list);
  }
  const weekKeys = new Set<string>([
    ...history.weeks.map((week) => week.weekStart),
    ...mineByWeek.keys(),
  ]);
  return [...weekKeys]
    .sort()
    .map((weekStart) => {
      const week = history.weeks.find((entry) => entry.weekStart === weekStart);
      const mine = mineByWeek.get(weekStart);
      return {
        weekStart,
        label: weekLabel(weekStart),
        area: week?.area?.median,
        national: week?.national?.median,
        mine: mine && mine.length > 0 ? mine[mine.length - 1] : undefined,
      };
    });
}

function PriceHistoryLockedTeaser() {
  const router = useRouter();
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2" data-testid="price-history-locked">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Price history</p>
          <p className="text-sm font-medium text-slate-800 mt-0.5">See if this was a good price</p>
          <p className="text-xs text-slate-600 mt-1">
            {PRO_PLAN_NAME} shows your price over time, typical prices near you and nationwide, and a Good / Great badge when we have enough data.
          </p>
        </div>
        <span aria-hidden="true" className="text-lg shrink-0">🔒</span>
      </div>
      <button
        type="button"
        onClick={() => router.push("/pricing/")}
        className="w-full sm:w-auto px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
      >
        Upgrade to Pro
      </button>
    </div>
  );
}

export function PriceHistoryCard({ barcode }: { barcode?: string | null }) {
  const productKey = pantryPriceProductKey(barcode);
  const { isPaid, tierInfo } = useSubscription();
  const [history, setHistory] = useState<PriceHistory | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!productKey || !isPaid) {
      setHistory(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(false);
    void preferredComparisonZip().then((zip) => getPriceHistory(productKey, { zip }))
      .then((data) => {
        if (!cancelled) setHistory(data);
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
          setHistory(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productKey, isPaid]);

  const rows = useMemo(() => (history ? toChartRows(history) : []), [history]);
  const hasSeries = rows.some((row) => row.area != null || row.national != null || row.mine != null);

  if (!productKey) return null;
  if (tierInfo != null && !isPaid) return <PriceHistoryLockedTeaser />;
  if (tierInfo == null) return null;


  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2" data-testid="price-history-card">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Price history</p>
          <p className="text-xs text-slate-600">Your scans, plus area and nationwide typical prices</p>
        </div>
        {history?.badge ? <PriceBadge badge={history.badge} /> : null}
      </div>

      {loading ? (
        <p className="text-xs text-slate-400 py-4 text-center">Loading prices…</p>
      ) : error ? (
        <p className="text-xs text-slate-400 py-4 text-center">Couldn&apos;t load price history.</p>
      ) : !hasSeries ? (
        <p className="text-xs text-slate-500 py-4 text-center">
          Not enough price data yet. Confirm a receipt with this item to start a history.
        </p>
      ) : (
        <div className="h-40 bg-white rounded-lg border border-slate-100 pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis
                tickFormatter={(value) => `$${Number(value).toFixed(2)}`}
                tick={{ fontSize: 10, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
                width={44}
                domain={["auto", "auto"]}
              />
              <Tooltip
                formatter={(value, name) => [formatUsd(Number(value)), String(name)]}
                contentStyle={{ fontSize: 12, borderRadius: 8 }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line
                type="monotone"
                dataKey="area"
                name="Area typical"
                stroke="#0d9488"
                strokeWidth={2}
                dot={false}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="national"
                name="Nationwide"
                stroke="#94a3b8"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="mine"
                name="You paid"
                stroke="#059669"
                strokeWidth={0}
                dot={{ r: 4, fill: "#059669", strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export { toChartRows };
