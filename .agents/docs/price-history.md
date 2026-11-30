# Receipt price history (PP-261)

Phase 1 design for extracting item prices from confirmed receipt scans and showing a per-product price history: the user's own points, a ZIP-area median, a nationwide median, and a "good price" badge.

Observations are captured for every signed-in user (they feed anonymous aggregates). The chart, area/national averages, and good-price badges are a Pro (or Family) feature. Free users see a locked teaser with an upsell to Pro. This doc is the internal design; it is not public marketing or policy copy.

## Goals

- Every confirmed receipt scan can contribute a unit price for each identifiable product.
- A user can see how an item's price has moved over time, near them and nationwide, and whether the price they just paid (or are about to pay) looks like a good price.
- Other people's raw prices, stores, and shopping trips are never exposed.

## Capture

Observations are recorded when the user taps **Confirm & Add All** on a receipt, not when the photo is first scanned. Scanning alone must not write prices: the user might cancel, and a rescan of the same receipt must not double-count.

Each row in `price_observations` stores:

| Field | Rule |
|-------|------|
| `product_key` | Canonical UPC-A (12 digits) when a manufacturer code can be rebuilt, or `plu:4053` / `plu:94053` for produce. If neither can be determined, skip the line. |
| `unit_price` | Unit price, not a line total. `2 @ 0.48` (line total `0.96`) stores `0.48`. Weighed items store price per pound only when `/lb` (or similar) is printed. Random-weight / price-embedded codes (leading 2) are skipped unless a per-lb price is present. |
| `quantity` | Receipt quantity (or weight). |
| `store_name` | Store name from the receipt header, if parsed. |
| `store_zip` | 5-digit ZIP, in this order: receipt header address (AI extraction, with a regex fallback on OCR text); then the account ZIP from Account settings (PP-262); then the weekly-ads ZIP already saved on the device, if the client sends it. Otherwise null. |
| `zip3` | First three digits of `store_zip`, or null. |
| `observed_at` | Receipt date if parsed, otherwise the confirm (scan-confirm) time. |
| `user_id` | The confirming user, for dedupe and rate limits only. Never returned in API payloads except as "my" points for that same user. |
| `receipt_hash` | SHA-256 of a canonical basket: store + receipt date (if any) + sorted `(product_key, unit_price, qty)`. Unique with `user_id` + `product_key`, so the same receipt rescanned does not double-count. A later trip with the same items but a different date is a new observation. |

Rate limit (abuse): 20 receipts and 200 observation rows per user per UTC day. Over-limit lines are skipped, not an error on inventory add.

## API

All routes require a signed-in user.

- `POST /api/price-history/observations` — record a confirmed receipt. Body: store, optional ZIPs, receipt date, items (name, qty, unit, price / unitPrice / pricePerLb, upc / barcode / plu / productKey). Server re-derives product keys, unit prices, zip, hash, and `observed_at`. Response: counts recorded / deduped / skipped. Never echoes other users' data.
- `GET /api/price-history?productKey=` — the caller's own points, plus weekly aggregates (area + national median and count), plus an optional `comparePrice` / `zip` used for the badge. Unknown or unparseable keys return an empty history, not an error.
- `POST /api/price-history/signals` — batch badges for the receipt review list. Same privacy rules.

### Privacy (k-anonymity)

- Raw points in the response are only the caller's.
- Aggregate medians and counts are included only when **at least 3 distinct users** contributed in that bucket (product + geo + week, or product + geo in the last 90 days for the badge).
- Aggregates never include store names or user ids.
- Prefer ZIP-5 area when it meets k-anon, else ZIP-3, else national. If national also has fewer than 3 users, omit the aggregate and do not show a badge.

Suggested public privacy-policy wording lives in the PP-261 ticket for Tylor's approval. Do not ship it to `/privacy` until he approves.

## "Good price" badge

Compare the price to the **area** 90-day median if that pool meets k-anon, otherwise the national 90-day median. Only when enough data exists:

| Badge | Rule |
|-------|------|
| **Great** | Price ≤ 10th percentile of the pool (only if the pool has at least 5 observations), **or** price ≤ 15% below the median. |
| **Good** | Price is below the median, but not Great. |
| **Typical** | Price equals the median (to the cent). |
| **High** | Price is above the median. |

## UI

- **Item Details** (edit-item modal): a compact Recharts (already a dependency) chart of weekly area + national medians, the user's own prices as points, and the badge when available. Produce items persist `plu:…` on the pantry barcode so the chart can be found later. If there is not enough data, show a short empty state, not a misleading badge.
- **Receipt review list**: show the extracted unit price and the badge when a signal is available (computed at scan time against current aggregates; the observation itself is written only on confirm).

## Entitlement

Tylor (5:42 PM CT, 2026-11-29): price history insights are Pro. Confirm-and-add still writes observations for free users, because aggregates need the data. `GET /api/price-history` and `POST /api/price-history/signals` return `{ locked: true }` with no averages, badges, or other users' data for free accounts. The receipt review list still shows the extracted price from that receipt.

## Follow-ups (PP-262)

Tylor (6:06 PM CT, 2026-11-29): publish the approved grocery-price-history paragraph on `/privacy` (contact `hello@mypantryhub.com`, already used on that page). Optional account ZIP in Account settings. Observation ZIP order is receipt header, then account ZIP, then weekly-ads ZIP, else null.

## Out of scope for Phase 1

- Public marketing copy changes.
- Selling or exporting price data, third-party price APIs, or new paid services.
- Charting items with no UPC or PLU.
- Household sharing of "my" points (each account sees only its own raw points).
