# PP-266: Google mobile search favicon and image thumbnail

**Status:** 📋 Open
**Priority:** P1
**Phase:** Growth / SEO
**Created:** 2026-12-01
**Source:** Tylor via Remy (Dec 1, ~8:17 PM CT): on Google mobile search, mypantryhub.com shows a generic globe instead of the Pantry Hub favicon and has no image thumbnail. Title shown was the stale "Easy Pantry Recipes from What You Have".
**Depends on:** PP-104 (icons/OG assets), PP-254 (recipe rich results)
**Blocks:** —
**Doc:** `.agents/docs/seo-aeo-audit-2026-11-22.md` (PP-104, PP-106)

---

## Problem

Google mobile results for Pantry Hub show a generic globe (not the jar favicon) and no thumbnail. PP-104 already shipped `/favicon.ico`, `/icon-192.png`, `/icon-512.png`, `/logo.png`, and a 1200×630 OG card, and PP-254 added 1200px recipe social images, Recipe JSON-LD, crawlable `<img>` tags on recipe pages, and `max-image-preview:large`. Gaps that still hurt eligibility:

- `favicon.ico` was only 16/32/48/64 and was listed first as `sizes="any"`. Google asks for a square icon at a multiple of 48px (48, 96, 192) linked with `<link rel="icon">`. There were no dedicated `/icon-48.png` or `/icon-96.png`.
- The homepage had **no crawlable `<img>`** in the HTML (the header used a Lucide chef-hat, not the logo file; the hero was text-only). Recipe detail pages already have an eager hero image; the hub's first cards were `loading="lazy"`.
- Default `og:image` / `twitter:image` pointed at the dynamic `/og-image` route (sets auth cookies, `cf-cache-status: DYNAMIC`) instead of the stable static `/og-image.png`.
- Organization JSON-LD `logo` was a bare URL, not an `ImageObject` with size.

This overlaps PP-104 and PP-254 (both already live). Those tickets stay closed; this is the follow-up to meet Google's current favicon and image-thumbnail rules and to request a recrawl.

## Behavior

- Homepage `<link rel="icon">` lists square PNGs at 48, 96, 192 (and 512), plus `/favicon.ico` (rebuilt with 16/32/48/96 from the existing 512 logo). URLs are stable and not blocked by `robots.txt`.
- Site default, home, and recipe hub `og:image` / `twitter:image` use the static 1200×630 `/og-image.png` with `summary_large_image`. Recipe pages keep their 1200×675 16:9 social image.
- The homepage has a real, non-lazy `<img>` (the 1200px OG card) high in the hero, and the header/brand mark uses `/logo.png`.
- Home JSON-LD: WebSite + Organization with a square logo ImageObject (≥112px, actually 512). Recipe pages keep Recipe schema with image.
- Googlebot is not challenged by Cloudflare for these URLs (finding only; do not change the CF dashboard). After deploy, inspect the homepage and top recipe URLs in Search Console. The API cannot click "Request indexing"; list those URLs for a manual click. Google may take days or weeks to refresh the favicon.

## Acceptance Criteria

- [ ] `/icon-48.png`, `/icon-96.png`, `/icon-192.png` are square multiples of 48px and linked with `<link rel="icon">` on the homepage; `/favicon.ico` exists and is also linked
- [ ] `robots.txt` does not block icons, images, `/_next/static`, or the image routes
- [ ] `og:image` and `twitter:image` are at least 1200px wide (`summary_large_image`) for the site default, home, and recipe pages
- [ ] A real crawlable `<img>` is high on the home page and on recipe pages
- [ ] JSON-LD: WebSite + Organization (logo ImageObject) on the home page; Recipe schema with image on recipe pages; JSON-LD parses
- [ ] lint, typecheck, and frontend build pass
- [ ] Shipped via PR to main, deployed, live `build-id.txt` verified
- [ ] Search Console URL Inspection run for the homepage and top 2–3 recipe URLs; sitemap resubmitted; URLs listed for a manual "Request indexing"
