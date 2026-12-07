# PP-269: Titles and meta for pages with impressions but 0 clicks (positions 5–20)

**Status:** ✅ Done Dec 7 2026, live build df75cf0 (commit df75cf0). Typecheck, lint, vitest 486/486, build, pre-commit pytest 739 passed, E2E smoke passed; live titles verified. Pricing body unchanged (title only; description already in range). GSC CTR recheck due ~Dec 21.
**Priority:** P2
**Phase:** SEO / CTR
**Created:** 2026-12-07
**Depends on:** — (coordinate with SEO & AEO Desk; not a PP-101–PP-111 duplicate)

## Problem
Search Console, sc-domain:mypantryhub.com, Nov 30–Dec 6 2026 (dataState all, pulled Dec 7 by the fix-and-test loop):

| Page | Clicks | Impr. | Avg pos |
|------|--------|-------|---------|
| /guides/barcode-scanning/ | 0 | 47 | 12.3 |
| /recipes/slow-cooker-pulled-pork/ | 1 | 30 | 11.9 |
| /pricing/ | 0 | 12 | 5.8 |
| /guides/barcode-vs-receipt-vs-manual/ | 0 | 6 | 19.8 |

These rank on page 1–2 but get almost no clicks. Current barcode guide title "How Barcode Scanning and Quick Scan Work | Pantry Hub" and its 200+ char description (truncated in results) don't match searcher intent.

## Scope
Rewrite `<title>` and meta description only (plus matching og/twitter title/description) for the pages above. No body copy, no new claims, no invented numbers.

Allowed paths: `frontend/app/guides/barcode-scanning/page.tsx`, `frontend/app/guides/barcode-vs-receipt-vs-manual/page.tsx`, `frontend/app/pricing/layout.tsx`, `frontend/content/recipes/slow-cooker-pulled-pork.ts`.

## Acceptance criteria
- Each title ≤ 60 chars, leads with the searcher's phrase, ends with "| Pantry Hub".
- Each description 120–155 chars, plain benefit, nothing false.
- Canonical URLs and JSON-LD unchanged; typecheck, lint, vitest and build pass.
- Live check after deploy: new titles/descriptions in curl output.
- Recheck GSC CTR for these pages 14 days after ship and note the result here.
