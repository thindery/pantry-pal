# PP-258: Stronger receipt swarm animation, and Scan Receipt found no items

**Status:** 🚧 In progress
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

- [ ] Take Photo items appear when the API returns them under `data`
- [ ] Swarm/orbit animation; `prefers-reduced-motion` respected
- [ ] Client long-edge cap raised; grocery-receipt prompt + OCR parser improved
- [ ] Zero AI items try the next provider; failure reason logged
- [ ] Regression test uses a synthetic text fixture, not Tylor's receipt
- [ ] Shipped; build-id matches the new commit
