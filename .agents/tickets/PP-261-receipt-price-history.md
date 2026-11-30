# PP-261: Receipt price history by ZIP and nationwide average

**Status:** ✅ Done
**Priority:** P2
**Phase:** Receipt scan
**Created:** 2026-11-29
**Depends on:** PP-259
**Blocks:** —
**Doc:** `.agents/docs/price-history.md`

---

## Problem

Tylor (t150u, 5:31 PM CT) wants item prices extracted from scanned receipts and kept as a price history per item, charted over time as people scan it, by ZIP code plus a nationwide average, so he can tell if a price is a good price.

Receipt review already shows names (and, after PP-259, product photos) but not a comparable unit price or any sense of whether $3.48 is a good deal.

## Behavior

- On **Confirm & Add All**, record a unit-price observation for each line that has a normalized product key (UPC-A or PLU). Skip lines with no key. Skip random-weight items unless a per-lb price is printed. Handle `2 @ 0.48` as unit price 0.48.
- Store ZIP from the receipt header address (AI extraction). Fallback: weekly-ads ZIP already on the device, if any. Else null. There is no server-side profile ZIP today.
- Dedupe with a content receipt hash so the same receipt rescanned does not double-count. `user_id` is stored only for dedupe and rate limits and is never exposed for other users.
- Item Details shows a small price chart (user points + area/national weekly medians) and a Great / Good / Typical / High badge when enough data exists (k-anon: ≥ 3 distinct users in the chosen pool over 90 days).
- Receipt review list shows the extracted price and the badge when available.
- Capture observations for every signed-in user (needed for aggregates). The chart, area/national averages, and good-price badges are Pro (or Family). Free users see a locked teaser / upsell to Pro, and still see the extracted price on the receipt list.
- No new paid services, no new dependencies, no secrets, no public marketing-copy changes. Privacy-policy wording is drafted below; do not publish it until Tylor approves the exact text.

## Acceptance Criteria

- [x] `price_observations` migration (039) + rollback
- [x] Design doc at `.agents/docs/price-history.md`
- [x] Unit tests: `2 @ 0.48` unit price, random-weight skipped unless per-lb, UPC-A / PLU keys, receipt-hash dedupe, k-anon hides aggregates below 3 users, badge thresholds
- [x] Capture runs on confirm, not on scan
- [x] GET history returns only the caller's raw points; aggregates are k-anon gated
- [x] Item Details chart + badge; receipt list price + badge
- [x] Observations recorded for free and paid users; chart, averages, and badges gated to Pro/Family (API + UI); free users see a locked teaser
- [x] Suggested privacy-policy wording is drafted below for Tylor, not published (published later in PP-262 after Tylor approved the exact text)
- [x] Shipped; `https://www.mypantryhub.com/build-id.txt` matches the merge commit

## Suggested privacy-policy wording (exact draft for Tylor's yes — do not publish yet)

Add a short section, after he approves, along these lines (contact already used on `/privacy` is hello@mypantryhub.com):

> **Grocery price history.** When you confirm a scanned grocery receipt, we may store the product code (UPC or produce PLU), the unit price, quantity, store name, the store’s ZIP code, and the receipt date (or the time you confirmed the scan if no date was printed). We use this to show you your own price history and anonymous area and nationwide price comparisons (medians and ranges). We do not show other people’s individual prices, stores, or shopping trips. Area and national figures are shown only when at least three different people have contributed prices for that product in that area. We do not sell this price data. To ask us to delete your price observations, email hello@mypantryhub.com.

## Decisions

1. **Pro gating (decided, Tylor, 5:42 PM CT).** Insights are Pro: still capture observations for all users; gate the chart, area/national averages, and good-price badges behind the existing Pro/Family entitlement. Free users see a locked teaser / upsell to Pro.
2. **Privacy policy (decided, Tylor, 5:42 PM CT).** Yes, it should mention price history. Draft the exact wording (below) and wait for Tylor's yes on that text before publishing anything to `/privacy`.

## Still open

- **ZIP source.** Resolved in PP-262: optional account ZIP; order is receipt header, then account ZIP, then weekly-ads ZIP, else null.

## Shipped

- ✅ Live Nov 29, ~5:56 PM CT, build `5b81060` ([#195](https://github.com/thindery/pantry-pal/pull/195)). Capture for all users; chart, averages, and badges are Pro/Family. Privacy wording was drafted here and published later in PP-262.
