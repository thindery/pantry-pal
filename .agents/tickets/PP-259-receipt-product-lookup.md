# PP-259: Enrich receipt scan items from the product lookup chain

**Status:** ✅ Done
**Priority:** P1
**Phase:** Receipt scan
**Created:** 2026-11-29
**Depends on:** PP-258
**Blocks:** —
**Doc:** —

---

## Problem

After PP-258, Scan Receipt finds line items, but the review list has no product images or catalog data. The receipt scan path never called the existing product lookup chain (cache → Open Food Facts → UPCitemdb).

CashSaver (Cost Plus) prints 10-digit codes that drop the UPC-A leading 0 and the trailing check digit:

- `4900007596` is Cherry Coke `049000075960`
- `2550030439` is Folgers coffee `025500304397`

Short produce PLUs are looked up in a local IFPS map (4053 → Lemons; 9xxxx → Organic …), not in UPC databases. Random-weight / price-embedded codes (leading 2) must not be looked up as manufacturer UPCs. Also handle UPC-E, EAN-13, GTIN-14, non-item lines (COST PLUS, deposits, bag fees), `2 @ 0.48` quantities, OFF name-search fallback, and a per-store cache of printed code → UPC.

## Behavior

- Extract SKU/UPC digits per line (AI + OCR).
- For 10–11 digit receipt codes, pad leading zeros to 11 digits and append the computed UPC-A check digit; also try the EAN-13 form (leading 0). Skip short PLUs.
- Look up cache first, then Open Food Facts, then UPCitemdb. Parallel with a small concurrency cap and timeouts; stop further external calls if a provider rate-limits.
- Fill name, brand, image, and category on the review list. If there is no code, a short Open Food Facts name search may run when it stays fast; otherwise keep the receipt name.
- Show thumbnails on the receipt results UI. Persist the barcode when adding items to inventory.

## Acceptance Criteria

- [x] Confirm receipt items were not previously matched against the product lookup chain
- [x] Unit tests: `4900007596` → `049000075960` and `2550030439` → `025500304397`
- [x] 4053 → Lemons; 94053 → Organic Lemons (local IFPS PLU map, no fake photos)
- [x] Random-weight (leading 2) not looked up; receipt name kept
- [x] UPC-E expands to UPC-A; EAN-13 / GTIN-14 normalize
- [x] Non-item lines skipped (coupons, deposits, bag fees, tax, totals, COST PLUS)
- [x] `2 @ 0.48` → quantity 2
- [x] No-code lines use OFF name search; keep receipt name if no confident match
- [x] Per-store receipt-code → UPC cache
- [x] Synthetic enrichment test (no customer receipt images)
- [x] Results UI shows product thumbnails when an image is found, otherwise a category icon
- [x] Shipped; `https://www.mypantryhub.com/build-id.txt` matches the merge commit

## Shipped

- ✅ Live Nov 29, ~4:51 PM CT, build `46f5f6b` ([#192](https://github.com/thindery/pantry-pal/pull/192)). CI green. Local check: 441 frontend tests; pytest 711 passed, 63 skipped.
- Receipt items were not previously matched against the product lookup chain. After this change, extracted codes are normalized and looked up cache → Open Food Facts → UPCitemdb; produce PLUs use a local IFPS map; the review list shows thumbnails or a category icon.
- Tylor's receipt photos were not committed.
