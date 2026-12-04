# PP-267 Cloudflare challenge blocks webhooks, robots.txt, sitemap and link previews

Priority: P0
Status: ⛔ Blocked — needs Tylor (Cloudflare dashboard change)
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

## Impact
- Billing risk (P0): Stripe webhooks (`/api/webhooks/stripe`) may be challenged, so a new checkout or cancel may not reach the backend and Pro entitlement would not sync. No Stripe events have fired since 2026-12-02 (payouts only), so no failed delivery seen yet.
- Resend webhooks (`/api/webhooks/resend`) likely blocked (last one hit the backend 2026-12-02 15:00 UTC).
- Link previews (iMessage, Slack, Facebook, Pinterest) and non-verified crawlers/AI answer engines can't read pages, og:image or robots.txt/sitemap.
- Google: URL inspection of / still PASS (last crawl 2026-11-30); verified Googlebot is probably let through, but confirm.

## Fix (Tylor, Cloudflare dashboard, $0)
1. Security → Bots: turn off Bot Fight Mode if it is on (free-plan Bot Fight Mode can't be skipped per path), and/or
2. Security → WAF → Custom rules: remove the challenge rule, or add a Skip rule for `/api/webhooks/*`, `/robots.txt`, `/sitemap.xml`, `/api/*`.
Optional: grant the Cloudflare connector Zone WAF Read + Bot Management Read so the lead can verify.

## Acceptance
- `curl -sI https://www.mypantryhub.com/` returns 200 with no `cf-mitigated` header.
- `curl -X POST https://www.mypantryhub.com/api/webhooks/stripe` reaches the backend (400/401 signature error, not a CF 403).
- robots.txt and sitemap.xml return 200 to curl.
- Stripe dashboard shows no failed webhook deliveries after the fix.
