# PP-271: Recipe titles/meta for page-1 queries with 0 clicks (shakshuka, brown sugar ham, rice and beans)

**Status:** ✅ Done Dec 9 2026, live build 2f3de6e (commit 2f3de6e). Typecheck, lint (0 errors), vitest 486/486, build, pre-commit pytest 739 passed, deploy smoke passed; live titles verified. GSC CTR recheck ~Dec 23.
**Priority:** P2
**Phase:** SEO / CTR
**Created:** 2026-12-09
**Depends on:** PP-270 (same pattern; not a PP-101–PP-111 duplicate)

## Problem
Search Console, sc-domain:mypantryhub.com, Dec 1–8 2026 (pulled Dec 9 by the fix-and-test loop):

| Page / query | Clicks | Impr. | Avg pos |
|------|--------|-------|---------|
| "easy shakshuka recipe" -> /recipes/shakshuka/ (page 80 impr, pos 17.0) | 0 | 24 | 6.9 |
| "brown sugar ham recipe" -> /recipes/brown-sugar-glazed-ham/ (page 38 impr) | 0 | 11 | 8.8 |
| /recipes/rice-and-beans-with-canned-beans/ (page) | 0 | 16 | 6.7 |

Titles don't lead with the searcher's phrase.

## Scope
Change only `seoTitle` and `metaSummary` in the three recipe files. No body copy, no new claims.

Allowed paths: `frontend/content/recipes/shakshuka.ts`, `frontend/content/recipes/brown-sugar-glazed-ham.ts`, `frontend/content/recipes/rice-and-beans-with-canned-beans.ts`.

## Acceptance criteria
- Each seoTitle plus " | Pantry Hub" stays ≤ 60 chars and leads with the query phrase; repo test needs seoTitle 38–52 chars and built meta 140–160 chars.
- Facts (30 minutes, about 2 hours, 40 minutes, one-pot) come from the recipe itself.
- Canonical and JSON-LD unchanged; typecheck, lint, vitest and build pass.
- Live curl shows the new titles after deploy. Recheck GSC CTR ~Dec 23.
