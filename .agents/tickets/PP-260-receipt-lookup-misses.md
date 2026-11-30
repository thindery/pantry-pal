# PP-260: Receipt lookup misses (no image / rate limit / abbreviations)

**Status:** ✅ Done
**Priority:** P1
**Phase:** Receipt scan
**Created:** 2026-11-29
**Depends on:** PP-259
**Blocks:** —
**Doc:** —

---

## Problem

Tylor rescanned a CashSaver receipt on build `46f5f6b` (~5:22 PM CT) and got 15 items. Ten had product photos. Three did not:

- Best Choice Italian fancy shredded cheese showed a generic box icon and category Other
- GT VEGGIE TRAY showed a produce icon only
- FRZ CUT OKRA showed an icon only

## Diagnosis (prod logs + `receipt_code_map` + live lookups, 5:22 PM CT)

- Ollama returned HTTP 429; Gemini extracted the 15 lines (same path as PP-258/259).
- Italian cheese: receipt printed `7003858242`, reconstructed to `070038582427` (EAN-13 `0070038582427`). Check digit 7 matches the package. The code was extracted correctly and cached during this scan. Open Food Facts has the product (`Bc Italian fancy shred`) but **no brand and no image**. UPCitemdb has no item for the UPC or the EAN. A loose name search for "Best Choice Italian fancy shredded cheese" returns a *different* Best Choice mozzarella (`0070038362036`) with a photo — that photo must not be used. No free catalog currently has a photo for `070038582427`.
- Veggie tray: OFF was rate-limited on `030223060444` (printed `3022306044`), then UPCitemdb was also rate-limited, and enrichment stopped further external calls. A later live OFF lookup of that same UPC returns **Cool Times Vegetable Tray with an image**. This was a retry/abort bug, not a missing catalog entry.
- Okra: no `receipt_code_map` row. After the 429, remaining external lookups and name search were skipped. "FRZ CUT OKRA" was not expanded to "Frozen Cut Okra".

## Behavior

- If OFF has a name but no image, still ask UPCitemdb for an image/brand.
- Retry a rate-limited lookup once; do not drop sibling codes after a single 429.
- Expand receipt abbreviations (`Bc` → Best Choice, `FRZ` → Frozen) for display and name search.
- Brand+name search may fill an image only when the search result's barcode matches the item's UPC. Never attach a different product's photo.
- User-confirmed barcode scans already write `product_cache`; keep any existing cached image if a later catalog hit has none, so a future photo sticks for the next receipt.
- Per-line debug logs (printed code, candidates, source, outcome, has_image). No PII (no raw receipt text, no user ids).

## Acceptance Criteria

- [x] Italian cheese: report printed `7003858242` → `070038582427`; no free DB photo (do not use the mozzarella image)
- [x] Veggie tray UPC `030223060444` is retried / not dropped after a 429
- [x] `FRZ`/`Bc` abbreviations expanded; category cheese → dairy
- [x] Existing cached images are not overwritten with a blank catalog result
- [x] Per-line enrich logs appear in backend logs
- [x] Unit tests for the above (no customer receipt images)
- [x] Custom loader: hunt → focus → glow (loop while pending), burst/fade-out when the result arrives; never static without motion or glow
- [x] Shipped; `https://www.mypantryhub.com/build-id.txt` matches the merge commit

## Shipped

- ✅ Live Nov 29, ~6:03 PM CT, build `9e2662d` ([#196](https://github.com/thindery/pantry-pal/pull/196); lookup fixes from [#194](https://github.com/thindery/pantry-pal/pull/194) `1cca54d` included). Verified `https://www.mypantryhub.com/build-id.txt` is `9e2662d`.
- Italian cheese (`7003858242` → `070038582427`): correct UPC, no free-catalog photo. Display name/brand/category are polished (Best Choice, dairy). A later same-barcode photo can fill in.
- Veggie tray (`3022306044` → `030223060444`): 429 retry so a rescan can attach the Cool Times photo when OFF is up.
- Okra: abbreviations expand to "Frozen Cut Okra"; no Kroger/other-chain photo without a confirmed UPC.
- Loader: hunt (fairy-dust wander), focus (settle on text rows/edges), glow (pulsing shimmer), loop, then burst/fade when results arrive. Reduced motion: label only, no frozen dots. Tylor's receipt photos were not committed.


## Scan overlay animation (added 2026-11-29 5:43 PM CT, refined 5:48 PM CT)

Tylor reported that on upload the receipt dots just appear statically on the image (screenshot at 5:22 PM CT: static green dots sitting on text, with "Reading your receipt…"). This is a custom loader, not a frozen field of dots.

Sequence, looping while the request is still pending:

1. HUNT — fairy-dust particles spawn from edges/corners, float in, wander and orbit around the receipt, searching (moving constantly).
2. FOCUS — they converge and settle onto the receipt's item text rows and edges (the 5:22 snapshot is the *target end-state* of this phase, not a stuck frame).
3. GLOW — once settled, a soft pulsing glow/shimmer on the dots while still waiting. Never sit static without motion or glow.
4. Release back into hunt and repeat if the request is still pending.
5. When the result arrives, a quick burst / fade-out, then show the items.

Also:

- Verify it actually animates on mobile Chrome: `requestAnimationFrame` keeps running after the image loads; `prefers-reduced-motion` is only treated as reduce when `matchMedia` confirms it (default is motion on; listen for changes). Genuine reduced motion is respected with the label only — no frozen dots parked on the text.
- Do not use per-particle `shadowBlur` (expensive on Android Chrome and can stall the frame loop).
- [x] Ship with the lookup fixes in this ticket.
