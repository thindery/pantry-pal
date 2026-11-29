# PP-258: Stronger receipt swarm animation, and Scan Receipt found no items

**Status:** ✅ Done
**Priority:** P1
**Phase:** User-reported
**Created:** 2026-11-29
**Depends on:** PP-257
**Blocks:** —

---

## Problem

After PP-257, Tylor liked the reading dots and wanted a stronger swarm/orbit. A long CashSaver (Cost Plus) camera receipt then showed `No items detected in receipt. Try a clearer image.` even though item lines (SKUs/PLUs, prices like `3.48 F`, `LEMONS 2 @ …`, Sprite, etc.) and a $57.34 total were visible.

Prod logs (4:03:59–4:04:02 PM CT): `ai_receipt provider=ollama outcome=cap detail=http_429 fallback=gemini`, then `POST /api/receipts/scan` 200. Receipts are not written to `llm_usage`. A live rerun of the in-app preview screenshot in the prod backend container (Ollama capped, free `gemini-3.1-flash-lite`) returned **15 items**, store Cash Saver, total **$57.34**. Pytesseract on that screenshot returned 0 items.

The UI always read `response.items` on a `{ success, data: { items } }` payload, so a successful scan presented as no items.

## Behavior

- Unwrap the receipt scan API `data` object so found items are shown.
- Particles swirl and orbit in flocks around the receipt, then periodically converge on its edges/text and disperse back into orbit. Reduced-motion unchanged (static dots + label).
- Taller receipt photos keep more resolution (4000px long edge). Prompt and OCR parser understand abbreviated grocery lines (`3.48 F`, `PLU`, `2 @ 0.48`). Empty AI results fall through to the next provider, then OCR. Log empty/final counts.

## Acceptance Criteria

- [x] Take Photo items appear when the API returns them under `data`
- [x] Swarm/orbit animation; `prefers-reduced-motion` respected
- [x] Client long-edge cap raised; grocery-receipt prompt + OCR parser improved
- [x] Zero AI items try the next provider; failure reason logged
- [x] Regression test uses a synthetic text fixture, not Tylor's receipt
- [x] Shipped; `https://www.mypantryhub.com/build-id.txt` shows `10893bc`

## Shipped

- ✅ Live Nov 29, ~4:20 PM CT, build `10893bc` ([#190](https://github.com/thindery/pantry-pal/pull/190)). CI green. Local check: 440 frontend tests; pytest 688 passed, 63 skipped.
- Root cause: the client read `response.items` on `{ success, data: { items } }`. Prod Gemini (`gemini-3.1-flash-lite`, after an Ollama 429) had already extracted 15 items and total $57.34 from the preview screenshot; pytesseract found 0. The UI still showed "No items detected."
- Tylor's receipt photos were run only on the existing prod pipeline and were not committed.
