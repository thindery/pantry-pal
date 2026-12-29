# PP-275 — Move e2e off GitHub Actions to the Mac Mini, add signed-in coverage, send one test alert

Priority: P1
Status: Done
Owner: Pantry Hub Lead
Created: 2026-12-29
Source: Tylor via Remy Grok (Dec 29): GitHub Actions minutes at 90% of the free 2,000 for December; pantry-pal is the second-biggest user.

## Allowed Paths
- `.github/workflows/**`
- `playwright.config.ts`
- `e2e/**` (specs, support, baselines; never `e2e/.auth/`)
- `package.json` (scripts only; no dependency changes)
- `deploy/deploy-docker.sh`, `deploy/prod-smoke-check.sh`, `deploy/send-smoke-alert.py`, `deploy/README.md`, `deploy/daily-e2e.sh` (new)
- `frontend/components/**`, `frontend/app/**` (only small UI fixes for real issues found by the signed-in form-control / axe checks)
- `e2e/README.md`, docs that mention CI e2e
- `.agents/tickets/PP-275-mini-e2e-signed-in-coverage.md`, `.agents/TICKET_STATUS.md`

## Rules for Coding Agent
- Only touch files in Allowed Paths.
- No dependency churn (no package.json dependency or lockfile changes).
- Never commit, push, or touch secrets. Never commit `2026-07-30`, `.agents/email-previews/`, `.agents/routines/`, storage state, or credentials.
- Do not send any email. Do not deploy.
- All specs import `{ test, expect }` from `e2e/support/fixtures.ts` (PP-253).
- Never complete a real Stripe payment or touch billing. Signed-in tests stay on the local harness with the mocked API and the free tier.
- Leave the launchd job `com.mypantryhub.prod-smoke` alone.

## A. Cut GitHub Actions minutes
1. Remove the `e2e-smoke` job (Playwright install + `test:e2e:gate` + artifact upload) from `.github/workflows/ci.yml`. No e2e/Playwright/browser/smoke job remains in any workflow.
2. Remove the duplicate `test` job in `deploy.yml` (it repeats ci.yml `quality`); keep the cheap `migration-check`, or remove the workflow if nothing is left.
3. Every remaining workflow has `paths` / `paths-ignore` filters so docs-only, `**.md`, and `.agents/**` changes do not trigger it, and `concurrency: { group: ${{ github.workflow }}-${{ github.ref }}, cancel-in-progress: true }`. No `schedule` triggers.
4. Nothing depends on a CI e2e run: `deploy/deploy-docker.sh` keeps running `npm run test:e2e:gate` locally on the Mini before SSH. Update docs/README text that says CI runs e2e.

## B. Signed-in coverage
1. Test account: reuse the existing local harness convention `e2e-user@example.test` (minted Auth.js session, PP-150) on the local stack; no prod account, no Stripe, free tier. Optional overrides read from `~/.config/pantry-pal/e2e.env` (mode 600, outside git).
2. A Playwright `setup` project signs in once and saves `storageState` to a gitignored path (`e2e/.auth/user.json`). Signed-in specs depend on the setup project and use that storageState.
3. New spec(s) cover, at all 4 viewports (desktop, tablet, iphone-14, pixel-7): pantry (`/dashboard/`, `/dashboard/inventory/`, `/dashboard/add-item/`), scan (`/dashboard/scan-barcode/` with the Type Barcode manual entry + lookup, `/dashboard/scan-receipt/` upload path), lists (`/dashboard/shopping-list/`), settings (`/dashboard/account/`), plus `/dashboard/recipes/`, `/dashboard/ledger/`, `/dashboard/session-history/`, `/dashboard/scan-usage/`, `/dashboard/weekly-ads/`, `/dashboard/shopping-session/`.
4. Each page runs `assertPageControlsAndLayout` (visible, >=44px, not clipped/overlapping, input+submit heights match, no horizontal scroll) and axe (fail on serious/critical).
5. Visual baselines (`toHaveScreenshot`) per signed-in page per viewport, committed for darwin (and linux if produced). Every new signed-in form baseline is reviewed by the lead at phone, tablet, and desktop.
6. Small UI bugs found are fixed and listed in this ticket.
7. `npm run test:e2e:gate` includes the signed-in specs.

## C. One real alert email
1. `deploy/send-smoke-alert.py` accepts an optional subject override (env `SMOKE_ALERT_SUBJECT`) and prints the Resend message id. Send exactly one email with subject "[Pantry Hub] TEST – prod smoke alert check (no action needed)" to the first ADMIN_EMAILS address only, and record the HTTP status and message id. (Lead performs the send.)

## Daily run
- `deploy/daily-e2e.sh`: runs the full gated suite (public + signed-in) on the Mini, exits non-zero on failure, writes a JSON report and a readable failing-test summary.


## UI fixes

Found by the signed-in form-control / axe checks (all minimal className/ARIA changes):

- `frontend/components/auth/UserButton.tsx`: added `aria-label="Sign out"` so the icon-only tablet button has an accessible name (axe critical).
- `frontend/components/dashboard/navbar.tsx`: responsive nav gaps, labels visually hidden until `xl` (fixes tablet horizontal overflow/clipping when the scan view locks body overflow), sign-out control >=44px.
- `frontend/components/ShoppingListRow.tsx`: 44px hit areas for check, steppers, menu trigger, menu items and details button; details button now contains only the item name (reason line and thumbnail are siblings) so the visible text matches the `View details for <item>` aria-label (axe `label-content-name-mismatch`) and unit tests keep passing.
- `frontend/components/dashboard/views/shopping-list-view.tsx`: 44px form inputs/buttons/links; `aria-label` on name, category, unit, quantity controls; category header `text-slate-600` and "Clear entire list" `text-rose-700` for AA contrast.
- `frontend/components/dashboard/views/inventory-view.tsx`: 44px search input, category filter/select, delete button, empty-state link.
- `frontend/components/dashboard/views/add-item-view.tsx`, `frontend/components/dashboard/add-item-form.tsx`: 44px back link, modal close button, inputs/selects, submit button; `htmlFor`/`id` pairs for item name, quantity, unit, category labels.
- `frontend/components/dashboard/views/scan-barcode-view.tsx`, `frontend/components/BarcodeScanner.tsx`: 44px Add/Used mode tabs; inactive tab and barcode caption contrast (`text-slate-600`); removed `-ml-1.5` that clipped the Back to Inventory button by 6px on phones.
- `frontend/components/dashboard/receipt-scanner.tsx`: 44px back button with `text-slate-600` contrast; 44px remove button.
- `frontend/components/dashboard/views/account-view.tsx`, `frontend/components/dashboard/AccountZipField.tsx`: 44px toggle (12x44 track with adjusted knob translate), buttons, mobile section button, ZIP input/save button.
- `frontend/components/dashboard/views/recipes-view.tsx`: 44px primary/tab/action buttons.
- `frontend/components/ActivityLedger.tsx`: 44px filter tabs/remove button; inactive tab contrast.
- `frontend/components/SessionHistory.tsx`: 44px back/tab controls; back-link and empty-state contrast.
- `frontend/components/ShoppingSessionView.tsx`: 44px tabs and start-session button; inactive tab contrast.
- `frontend/components/ShoppingSessionView.tsx`: removed stray literal JSX parentheses around the Start Session conditional (`(` before `{activeTab === 'active' && ...` and its matching text paren) that rendered as a visible "(" and ")" next to the button; the conditional is now a normal JSX expression. Signed-in `shopping-session` baselines regenerated.
- `frontend/components/dashboard/views/weekly-ads-view.tsx`: 44px checkbox hit area, ZIP input, enable-alert button.

## Test suite fixes

- `e2e/analytics-consent.spec.ts`: consent-path specs use the production-like `app.pantryhub.localhost` hostname (Chromium resolves `*.localhost` to loopback) because PP-253 intentionally skips GA and the banner on `localhost`/`127.0.0.1`/`::1`; updated the stale "IP anonymization" copy assertion to match `frontend/app/privacy/page.tsx`.

## Verification

- `npm run test:e2e:gate`: **416 passed, 0 failed** (desktop 193, tablet 40, iphone-14 142, pixel-7 40, setup 1).
- `./deploy/daily-e2e.sh`: exit 0; JSON report at `~/Library/Logs/pantry-pal/e2e-daily.json`, summary at `~/Library/Logs/pantry-pal/e2e-daily-summary.txt`.
- Part C: `deploy/send-smoke-alert.py` reads `SMOKE_ALERT_SUBJECT` and prints the Resend response `id` (no email sent).

## Acceptance Criteria
- [x] A1–A4 done; workflow files reviewed.
- [x] B1–B7 done; full local gated suite green; baseline screenshots reviewed.
- [x] C1 done; one test alert accepted by Resend.
- [x] PR #210 merged (5417bc6); deployed, live 5417bc6; ticket closed.

## Lead review (Dec 29)

- Reviewed the full diff and all 52 signed-in baselines (13 pages x desktop, tablet, iphone-14, pixel-7).
- Found and fixed stray literal "(" ")" beside Start Session on /dashboard/shopping-session/ (see UI fixes).
- `frontend/tests/pantry-list-row.test.tsx`: updated the stepper size expectation from w-8/h-8 to w-11/h-11 to match the 44px fix. Frontend unit tests 486 passed; backend pytest 749 passed.
- Full local gate re-run: 416 passed (desktop 193, iphone-14 142, tablet 40, pixel-7 40, setup 1).
- Prod smoke (origin via SSH tunnel): 12 passed, 1 skipped (the local-only setup), so the setup dependency does not skip prod smoke.
- Test account: `e2e-user@example.test`, a minted local-harness session only (no prod account, no password, no Stripe). Optional override file `~/.config/pantry-pal/e2e.env` on the Mini (mode 600). Storage state: `e2e/.auth/user.json` (gitignored).
- Note: on phone full-page baselines the fixed bottom nav is drawn at its viewport position mid-page; this is a screenshot artifact, not an overlap.
- Part C: the first real send attempt got Resend HTTP 403 "error code: 1010" because Cloudflare in front of api.resend.com rejects the default Python-urllib User-Agent. No email was sent. Added `User-Agent: pantry-hub-smoke-alert/1.0` to `deploy/send-smoke-alert.py`. The retry was accepted: HTTP 200, Resend message id `01a2c3df-6787-7b24-a787-5a4752115f80`, subject "[Pantry Hub] TEST – prod smoke alert check (no action needed)", to the first ADMIN_EMAILS address only (Dec 29, 4:15 PM CT). Before this fix, real failure alerts would also have been rejected.

## Ship notes

- PR: https://github.com/thindery/pantry-pal/pull/210 (merged Dec 29). Commits eee4f3e, 92deeb8, merge 5417bc6.
- Deployed Dec 29 via `./deploy/deploy-docker.sh main` from a fresh origin/main worktree on the internal disk. The deploy gate passed 416/416 and the post-deploy prod smoke passed. Origin build-id.txt: 5417bc6.
- Note: a first deploy attempt from a worktree under `/Users/thindery/wt` (symlink to the external T7 volume) failed the gate because headless Chromium crashed there (GPU process exit, icudtl.dat not found). Nothing was deployed by that attempt. Use a worktree on the internal disk for deploys and the daily run.
- `./deploy/daily-e2e.sh` after deploy: exit 0, 416 passed.
