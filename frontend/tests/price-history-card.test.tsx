import { describe, expect, it, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import type { PriceHistory } from "@/types";
import { PriceHistoryCard, toChartRows } from "@/components/dashboard/PriceHistoryCard";
import { PriceBadge } from "@/components/dashboard/PriceBadge";

const { subscriptionState } = vi.hoisted(() => ({
  subscriptionState: { isPaid: true, tierInfo: { tier: "pro" } as { tier: string } | null },
}));

vi.mock("@/services/priceHistory", () => ({
  getPriceHistory: vi.fn(),
  savedFallbackZip: () => "65802",
  preferredComparisonZip: async () => "65802",
}));

vi.mock("@/services/subscription", () => ({
  useSubscription: () => subscriptionState,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import { getPriceHistory } from "@/services/priceHistory";

const history: PriceHistory = {
  productKey: "049000075960",
  locked: false,
  badge: {
    level: "good",
    label: "Good",
    median: 3.79,
    deltaPct: -8.2,
    sampleCount: 12,
    sampleUsers: 4,
    basis: "zip3",
  },
  mine: [{ observedAt: "2026-11-29", unitPrice: 3.48, storeName: "Cash Saver" }],
  weeks: [
    {
      weekStart: "2026-11-23",
      areaLevel: "zip3",
      area: { median: 3.79, count: 8 },
      national: { median: 3.99, count: 20 },
    },
  ],
};

describe("toChartRows", () => {
  it("merges weekly aggregates with the user's points", () => {
    const rows = toChartRows(history);
    expect(rows).toHaveLength(1);
    expect(rows[0].area).toBe(3.79);
    expect(rows[0].national).toBe(3.99);
    expect(rows[0].mine).toBe(3.48);
  });
});

describe("PriceBadge", () => {
  it("renders the label and a useful title", () => {
    render(<PriceBadge badge={history.badge!} />);
    const badge = screen.getByText("Good");
    expect(badge).toBeInTheDocument();
    expect(badge.getAttribute("title") || "").toMatch(/8.2% below/);
  });
});

describe("PriceHistoryCard", () => {
  beforeEach(() => {
    vi.mocked(getPriceHistory).mockReset();
    subscriptionState.isPaid = true;
    subscriptionState.tierInfo = { tier: "pro" };
  });

  it("renders nothing without a product key", () => {
    const { container } = render(<PriceHistoryCard barcode={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows a locked Pro teaser for free users and does not fetch history", () => {
    subscriptionState.isPaid = false;
    subscriptionState.tierInfo = { tier: "free" };
    render(<PriceHistoryCard barcode="049000075960" />);
    expect(screen.getByTestId("price-history-locked")).toBeInTheDocument();
    expect(screen.getByText("See if this was a good price")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upgrade to Pro" })).toBeInTheDocument();
    expect(getPriceHistory).not.toHaveBeenCalled();
    expect(screen.queryByText("Good")).not.toBeInTheDocument();
  });

  it("shows an empty state when there is not enough data", async () => {
    vi.mocked(getPriceHistory).mockResolvedValue({
      productKey: "049000075960",
      badge: null,
      mine: [],
      weeks: [],
    });
    render(<PriceHistoryCard barcode="049000075960" />);
    await waitFor(() => {
      expect(screen.getByText(/Not enough price data yet/)).toBeInTheDocument();
    });
    expect(screen.queryByText("Good")).not.toBeInTheDocument();
  });

  it("shows the badge when history is available", async () => {
    vi.mocked(getPriceHistory).mockResolvedValue(history);
    render(<PriceHistoryCard barcode="049000075960" />);
    await waitFor(() => {
      expect(screen.getByText("Good")).toBeInTheDocument();
    });
    expect(screen.getByTestId("price-history-card")).toBeInTheDocument();
  });
});
