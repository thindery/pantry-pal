# PP-254: Recipe hub and recipe pages earn Google rich results (number-led title, dates, images, JSON-LD)

**Status:** ✅ Live Nov 28, ~3:35 PM CT, build `6628303`, [#182](https://github.com/thindery/pantry-pal/pull/182). Manual follow-up: click "Request indexing" in Search Console
**Priority:** P1
**Phase:** Growth / SEO
**Created:** 2026-11-28
**Source:** Tylor via Remy (Nov 28, 2:54 PM CT): Google shows competitors with number-led titles, dates and thumbnails; our listing reads "Easy Pantry Recipes from What You Have" with no image or date. Google's AI Overview already cites Black Bean Tacos and Canned Tuna Pasta.
**Depends on:** PP-184, PP-238, PP-239
**Blocks:** —
**Doc:** `.agents/docs/seo-aeo-audit-2026-11-22.md` (PP-106 structured data)

---

## Problem

`/recipes/` has the title "Easy Pantry Recipes from What You Have", no visible date, and only a BreadcrumbList. Recipe pages have Recipe JSON-LD but no `dateModified`, a single 1152px 4:3 image, no `publisher`, `recipeCuisine`, or visible dates, and og:image is the 1152px source file (under 1200px).

## Behavior

- Hub title is built from the real recipe count at build time: `<N>+ Easy Pantry Recipes From What You Have | Pantry Hub`. Stronger meta description. H1 matches. Visible "Published / Updated" dates taken from the real recipe data. `ItemList` JSON-LD with every recipe URL in display order.
- Recipe pages: Recipe JSON-LD adds `dateModified`, `publisher`, `mainEntityOfPage`, `recipeCuisine` (only where the origin is clear), richer `keywords`, `recipeYield` as `["N", "N servings"]`, and `image` as 1:1, 4:3 and 16:9 URLs, each 1200px wide. Visible Published / Updated dates. og:image and twitter:image are the 1200x675 derivative; og:type is `article` with published and modified times.
- Images: 288 derivatives (96 recipes x 16:9 1200x675, 4:3 1200x900, 1:1 1200x1200) generated from the existing illustrations by `frontend/scripts/generate-recipe-image-variants.sh` (ImageMagick, no new dependencies) into `frontend/public/recipes/social/`. Sources are 1000 to 1152px wide, so every derivative is a small upscale (1.04x to 1.2x for 4:3 and 16:9; 1:1 is 1.4x to 1.6x because it is a center crop). Quality checked on the worst case (1000px source).
- Sitewide robots meta gets `max-image-preview:large` (still `index, follow`).
- No nutrition: the recipe data has none, so none is emitted. No ratings or reviews.
- Dates: the recipe data already has `datePublished` and `updated` (all 2026-11-26), which matches each file's first and last git commit date.
- The images are AI illustrations (alt text and the on-page caption say so). They are not photos.

## Acceptance Criteria

- [x] Hub title, description, H1, visible dates, ItemList JSON-LD
- [x] Recipe JSON-LD fields above, visible dates, article OG type, 1200px+ og:image
- [x] 288 image derivatives at 1200px wide, test asserts every file and its pixel size
- [x] `max-image-preview:large` in the root robots meta
- [x] Typecheck, lint, tests, build
- [x] Deployed; live hub and a recipe verified (title, robots, og:image, JSON-LD). `build-id.txt` = `6628303`
- [x] Sitemap resubmitted (HTTP 204); URL Inspection run on the hub, Black Bean Tacos and Canned Tuna Pasta. All are indexed and Google already detects Recipes + Breadcrumbs, but the last crawl was Nov 27, before this change, so the new fields show after the next crawl
- [ ] Manual: someone clicks "Request indexing" in Search Console for the hub and top recipes (the API cannot)

## Allowed paths

`frontend/app/recipes/**`, `frontend/components/recipes-public/**`, `frontend/content/recipes/**`, `frontend/lib/site-metadata.ts`, `frontend/app/layout.tsx`, `frontend/public/recipes/social/**`, `frontend/scripts/generate-recipe-image-variants.sh`, `frontend/tests/**`, this ticket and its `TICKET_STATUS.md` row.
