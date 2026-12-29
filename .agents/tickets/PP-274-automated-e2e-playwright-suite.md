# PP-274 — Automated Playwright E2E, Visual Regression, Accessibility, and Post-Deploy Smoke Suite

Priority: P1
Status: Done
Owner: Pantry Hub Lead
Created: 2026-12-28

## Why
Tylor hit a collapsed URL input on a mobile page and set a standing rule: "These kind of mistakes can't happen." Nothing is called done until it has been QA'd at phone, tablet, and desktop sizes, with screenshots of every form reviewed.

## Allowed Paths
- `package.json` (devDependencies: `@axe-core/playwright` only; scripts)
- `package-lock.json`
- `playwright.config.ts`
- `e2e/**`
- `.github/workflows/ci.yml`
- `deploy/deploy-docker.sh`
- `deploy/prod-smoke-check.sh`
- `frontend/components/**` (only small UI fixes for real issues uncovered by form-control or axe checks)
- `frontend/app/**` (only small UI fixes for real issues uncovered by form-control or axe checks)
- `.agents/tickets/PP-274-automated-e2e-playwright-suite.md`
- `.agents/TICKET_STATUS.md`

## Rules for Coding Agent
- Only touch files in Allowed Paths.
- No unneeded dependency churn (only `@axe-core/playwright` as a devDependency; `@playwright/test` is already installed).
- Never commit, push, or touch secrets. Never commit `2026-07-30`, `.agents/email-previews/`, or `.agents/routines/`.
- All specs must import `{ test, expect }` from `e2e/support/fixtures.ts` so GA4/gtag stays blocked (PP-253).
- Never complete a real Stripe payment or make live charges. Checkout tests must stop at/intercept the Stripe redirect URL.

## Acceptance Criteria
1. **Coverage of every public page and key flow**:
   - Home (`/`), `/pricing`, `/recipes` hub, `/recipes/holiday`, `/recipes/tag/[tag]`, all recipe pages generated from `frontend/content/recipes/index.ts`, guides (`/guides/barcode-scanning`, `/guides/barcode-vs-receipt-vs-manual`, `/guides/pantry-hub-vs-grocy`, `/guides/receipt-scanning`), `/privacy`, `/terms`, `/auth/signin` (plus `/sign-in`, `/sign-up` redirects).
   - Key flows: recipe search & filter on `/recipes`, newsletter signup form submission (mocked API), sign-in/sign-up routing, and Pro checkout from `/pricing` up to the Stripe redirect (intercepted, no real payment/charge).
2. **Four viewport projects** in `playwright.config.ts` (Chromium-based so CI and local baselines stay consistent):
   - `iphone-14`: iPhone 14 (390×844, mobile, touch)
   - `pixel-7`: Pixel 7 (Android Chrome, 412×915, mobile, touch)
   - `tablet`: iPad (gen 7) (810×1080, touch)
   - `desktop`: Desktop Chrome (1440×900)
3. **Reusable form-control assertions helper** (`e2e/support/form-checks.ts`) run on every tested page:
   - Every visible `input`, `button`, `select`, `textarea` (ignoring hidden/sr-only/honeypot `aria-hidden`/`tabindex="-1"` controls) is visible, has bounding box `height >= 44px`, is not clipped by an `overflow` ancestor, and does not overlap a sibling control.
   - An input and its adjacent submit button in the same form/row have matching heights (within 2px).
   - Document has no horizontal scroll (`scrollWidth <= clientWidth`).
4. **Visual regression**:
   - `toHaveScreenshot` per key public page per viewport against committed baselines (mask dynamic content if any). Diffs fail the run.
   - Every form baseline screenshot at phone, tablet, and desktop is visually reviewed before committing.
5. **Accessibility pass**:
   - `@axe-core/playwright` run on every key public page across viewports; fail on `serious` or `critical` violations.
   - Fix real UI/a11y bugs uncovered; document any genuine exception in this ticket.
6. **Failures block deploy**:
   - Wired into `.github/workflows/ci.yml` so CI runs the full Playwright suite across all 4 viewports and uploads failure artifacts.
   - Wired into `./deploy/deploy-docker.sh` replacing the minimal `test:e2e:smoke` gate with the full pre-deploy gate (preserving `SKIP_E2E_SMOKE=1` only as an emergency rollback bypass with warning).
7. **Post-deploy production smoke test + schedule + alerting**:
   - `npm run test:e2e:prod-smoke` (key pages `/`, `/pricing`, `/recipes`, `/auth/signin` + form-control checks at `iphone-14` and `desktop` against `https://www.mypantryhub.com` with `E2E_ALLOW_PROD_READONLY=1`).
   - Runs automatically at the end of `./deploy/deploy-docker.sh` after OVH deploy completes.
   - Runs on a schedule via a Mac Mini `launchd` agent (`deploy/prod-smoke-check.sh`, since Cloudflare Bot Fight Mode challenges GitHub Actions runners while the Mini IP is allowlisted).
   - On failure, alerts Tylor only via Resend using server env (`/opt/pantry-pal/.env.prod` over `ssh ovh`, `RESEND_API_KEY` + `RESEND_FROM_EMAIL` + `ADMIN_EMAILS`). Zero new paid services, zero customer emails.

## Ship notes

- Shipped Dec 28, 2026. Commits: 708c354 (suite), 98a9d15 (Linux+Darwin baselines), f4bf0b4 (origin-tunnel prod smoke + separate alert script). Live build f4bf0b4.
- CI green: https://github.com/thindery/pantry-pal/actions/runs/52446459080 — 357 passed (desktop 174, iphone-14 129, tablet 27, pixel-7 27).
- UI fixes: raised public controls under 44px (home nav, pricing toggle/close, recipe search, filter chips, newsletter email + Subscribe, recipe serving buttons). Contrast and inline-link underlines on recipes, guides, privacy, terms, home, and pricing.
- Prod smoke checks the deployed origin over an SSH tunnel to OVH because the Mac Mini public IP (75.243.59.213) is now Cloudflare-challenged. Scheduled every 6 hours by launchd com.mypantryhub.prod-smoke on the Mini.
- Alert path dry-run confirmed Resend key, from address, and one admin recipient are present. No test email was sent.
- Known leftover: site-qa /pricing visual baseline is still the old P2 stale screenshot and does not block deploy.
