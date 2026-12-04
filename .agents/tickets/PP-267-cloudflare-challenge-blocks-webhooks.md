# PP-267 Cloudflare challenge blocks webhooks, robots.txt, sitemap and link previews

Priority: P0
Status: ⛔ Blocked — needs Tylor (Cloudflare dashboard change). Rechecked 2026-12-04 ~2:45 PM CT: not fully cleared.
Filed: 2026-12-04 (fix-and-test loop, daily sweep)

## Problem
Since sometime after the 2026-12-03 8:55 AM CT sweep (which got 200s), every non-browser request to www.mypantryhub.com gets a Cloudflare managed challenge: HTTP 403, `cf-mitigated: challenge`, "Just a moment...". Checked 2026-12-04 ~9:10 AM CT from the Mac Mini and from the box (two IPs):

- `/`, `/pricing`, `/recipes` → 403 challenge
- `/robots.txt`, `/sitemap.xml` → 403 challenge
- `POST /api/webhooks/stripe`, `/api/health` → 403 challenge
- `api.mypantryhub.com/health` → 403
- `/build-id.txt` → 200 (cached/excluded)
- Origin is healthy: nginx on OVH returns 200 for Host www.mypantryhub.com.

Zone settings readable via the Cloudflare connector: security_level = medium (not Under Attack), browser_check = on. Bot Management and WAF custom rules could not be read: the connector token lacks `bot-management.read` and `zone-waf.read`. Likely cause (hunch, unverified): Bot Fight Mode or a new WAF/custom challenge rule.

## Recheck 2026-12-04, ~2:42–2:45 PM CT

The blanket 403 outage from ~9:10 AM CT is no longer constant. Unsigned Stripe and Resend webhook POSTs now reach the FastAPI backend with the expected 400 signature errors, and most page crawls return 200. Cloudflare still intermittently challenges non-browser requests (`cf-mitigated: challenge`), so this ticket stays blocked.

Checked from the Mac Mini and (where noted) the box, with no cookies.

| URL | Result |
|-----|--------|
| `HEAD`/`GET` `/` | Usually 200, no `cf-mitigated`. One Mini `HEAD` in a 5-request burst returned 403 with `cf-mitigated: challenge`. A later 8x `GET` and 6x `HEAD` were all 200. Box `HEAD` 200. Googlebot UA `HEAD` 200. |
| `HEAD` `/robots.txt` | First Mini `HEAD` at ~2:42 PM CT: 403 `cf-mitigated: challenge`. Later Mini `HEAD`/`GET` bursts and the box check: 200, no `cf-mitigated`, 193-byte robots.txt. Googlebot UA: 200. |
| `HEAD` `/sitemap.xml` | 200, no `cf-mitigated` (Mini, box, and Googlebot UA). |
| `HEAD`/`GET` `/api/health` | 307 to `/auth/signin?callbackUrl=/api/health`. No `cf-mitigated` — this is the Next.js app, not a Cloudflare challenge. |
| `HEAD` `/build-id.txt` | 200, no `cf-mitigated`. |
| `POST` `/api/webhooks/stripe` (unsigned) | 400 `Missing stripe-signature header`, no `cf-mitigated`. All 7 probes (Mini, box, and a 5-request burst) reached the backend. |
| `POST` `/api/webhooks/resend` (unsigned) | 400 `Invalid webhook signature`, no `cf-mitigated`. All 6 probes reached the backend. |

`docker logs pantry-pal-backend --since 2026-12-03T06:00:00Z` shows only these probe POSTs for `/api/webhooks/stripe` and `/api/webhooks/resend` (all 400). No real Stripe or Resend webhook deliveries in that window.

### Stripe (read-only, Pantry Hub live account)

- Production webhook endpoint is enabled at `https://www.mypantryhub.com/api/webhooks/stripe` (`checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `invoice.upcoming`, `customer.subscription.created/updated/deleted`, `charge.refunded`, `charge.refund.updated`).
- Events since 2026-12-03 00:00 CT: none.
- Failed or pending deliveries in that window (`delivery_success=false`): none.
- Latest events before the window: `payout.updated` / `payout.paid` on 2026-12-01, 11:06 PM CT, all with `pending_webhooks=0`. No `checkout.session.completed`, `customer.subscription.*`, or `invoice.*` events in the recheck window.
- The Stripe connector can list events, `pending_webhooks`, and the `delivery_success=false` filter. It cannot list per-attempt webhook delivery logs.
- No entitlement mismatch to check: no billing events fired during the outage or recheck window.

### Cloudflare (read-only)

Zone `mypantryhub.com` is on the Free Website plan. Readable settings are unchanged from the morning: `security_level=medium`, `browser_check=on`, `challenge_ttl=1800`, legacy `waf=off`. Bot Management and WAF custom/firewall rules still return 403 (connector lacks `bot-management.read` and `zone-waf.read`). Likely cause remains Bot Fight Mode and/or Browser Integrity Check (`browser_check=on`) on the free plan. Cannot confirm whether Bot Fight Mode was changed.

## Impact
- Billing risk (P0): still present if a Cloudflare challenge hits `/api/webhooks/stripe`. Afternoon probes reached the backend, but challenges still appear on other paths, so a future Stripe delivery is not proven safe.
- Resend webhooks: afternoon probes reached the backend; same intermittent-challenge caveat.
- Link previews and non-verified crawlers can still be challenged (seen this afternoon on `/` and `/robots.txt`).
- Verified Googlebot UA received 200s on `/`, `/robots.txt`, and `/sitemap.xml` during the recheck.

## Fix (Tylor, Cloudflare dashboard, $0)
1. Security → Bots: turn off Bot Fight Mode if it is on (free-plan Bot Fight Mode can't be skipped per path), and/or
2. Security → WAF → Custom rules: remove the challenge rule, or add a Skip rule for `/api/webhooks/*`, `/robots.txt`, `/sitemap.xml`, `/api/*`.
Optional: grant the Cloudflare connector Zone WAF Read + Bot Management Read so the lead can verify. Browser Integrity Check (`browser_check`) is still on and may also be contributing.

## Acceptance
- `curl -sI https://www.mypantryhub.com/` returns 200 with no `cf-mitigated` header. **Not met** — still intermittent 403 `cf-mitigated: challenge`.
- `curl -X POST https://www.mypantryhub.com/api/webhooks/stripe` reaches the backend (400/401 signature error, not a CF 403). **Met in the afternoon probes; still at risk while challenges continue.**
- robots.txt and sitemap.xml return 200 to curl. **Sitemap met; robots.txt still intermittently 403.**
- Stripe dashboard shows no failed webhook deliveries after the fix. **No Stripe events since 2026-12-03 00:00 CT, so no failed deliveries to review.**
