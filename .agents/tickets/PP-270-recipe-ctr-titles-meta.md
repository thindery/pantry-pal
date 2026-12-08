# PP-270: Recipe titles/meta for page-1 recipes with impressions but 0 clicks

**Status:** ✅ Done Dec 8 2026, live build 72e4f14 (commit 72e4f14). Typecheck, lint, vitest 486/486, build, pre-commit pytest 739 passed, deploy smoke passed; live titles verified. GSC CTR recheck ~Dec 22.
**Priority:** P2
**Phase:** SEO / CTR
**Created:** 2026-12-08
**Depends on:** PP-269 (same pattern; coordinate with SEO & AEO Desk; not a PP-101–PP-111 duplicate)

## Problem
Search Console, sc-domain:mypantryhub.com, Dec 1–7 2026 (pulled Dec 8 by the fix-and-test loop):

| Page | Clicks | Impr. | Avg pos | Top query |
|------|--------|-------|---------|-----------|
| /recipes/chicken-pot-pie/ | 0 | 34 | 4.4 | pie-crust / bake-temp questions |
| /recipes/chicken-noodle-soup/ | 0 | 27 | 6.8 | "homemade chicken noodle soup" (22 impr, pos 6.5) |
| /recipes/easy-lasagna/ | 0 | 20 | 9.5 | "quick lasagna dinner" (17 impr, pos 9.6) |

Titles don't lead with the searcher's phrase, and the built meta descriptions run ~158–162 chars.

## Scope
Change only `seoTitle` and `metaSummary` in the three recipe files. No body copy, no new claims.

Allowed paths: `frontend/content/recipes/chicken-pot-pie.ts`, `frontend/content/recipes/chicken-noodle-soup.ts`, `frontend/content/recipes/easy-lasagna.ts`.

## Acceptance criteria
- Each title ≤ 60 chars with " | Pantry Hub", leading with the query phrase.
- Facts (425°F, 45 and 75 minutes) come from the recipe itself.
- Canonical and JSON-LD unchanged; typecheck, lint, vitest and build pass.
- Live curl shows the new titles after deploy. Recheck GSC CTR ~Dec 22.
