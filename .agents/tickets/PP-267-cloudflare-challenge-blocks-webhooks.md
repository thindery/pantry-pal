# PP-267 Cloudflare challenge blocks webhooks, robots.txt, sitemap and link previews

Priority: P0
Status: ✅ Done — 2026-12-04, ~2:56 PM CT (independent verify after Dev Ops fix at ~2:55 PM CT)
Filed: 2026-12-04 (fix-and-test loop, daily sweep)

## Problem
Since sometime after the 2026-12-03 8:55 AM CT sweep (which got 200s), non-browser requests to www.mypantryhub.com got a Cloudflare managed challenge: HTTP 403, `cf-mitigated: challenge`, "Just a moment...". Checked 2026-12-04 ~9:10 AM CT from the Mac Mini and from the box (two IPs): `/`, `/pricing`, `/recipes`, `/robots.txt`, `/sitemap.xml`, `POST /api/webhooks/stripe`, and `/api/health` were challenged. `/build-id.txt` stayed 200. The origin on OVH was healthy.

A 2:42–2:45 PM CT recheck found the blanket outage was no longer constant (unsigned webhook POSTs reached the backend), but Mini bursts still saw intermittent 403 `cf-mitigated: challenge` on `/` and `/robots.txt`.

## Cause
Dev Ops, 2026-12-04 ~2:55 PM CT: the OVH autoblocker added a Managed Challenge IP rule on 2026-11-25 for the Mini's ISP IP `147.153.242.213`, and Bot Fight Mode challenged OVH's IPv6 checks (`2604:2dc0:101:200::4419`).

Bot Fight Mode and the security level were not the thing that changed this afternoon. No path skips were added for this fix. Dev Ops reported 0 real Stripe, Svix, or Googlebot IPs challenged in about 4 weeks of security events, and the existing `POST /api/webhooks/resend` skip covers Svix.

## Fix
Cloudflare IP Access Rules on the mypantryhub.com zone set to Allow for:

- `147.153.242.213` (Mini ISP)
- `69.71.12.204`
- `15.204.254.25` (OVH)
- `2604:2dc0:101:200::4419` (OVH IPv6)

Bot Fight Mode and the security level are unchanged.

## Rollback
Delete the 3 new Allow rules and patch rule `d74242e0` back to `managed_challenge`.

## Verify 2026-12-04, ~2:56 PM CT (independent)

No-cookie bursts from the Mac Mini and from OVH (`ssh ovh`). No `cf-mitigated` header and no 403 on any request.

### Mini — 2:56:14 PM CT — 38 requests, 0 challenges, 0 curl failures

- 5× `HEAD` `www.mypantryhub.com` `/`, `/robots.txt`, `/sitemap.xml` → 200, no `cf-mitigated` (15)
- 5× `HEAD` `mypantryhub.com` `/`, `/robots.txt`, `/sitemap.xml` → 301 to the www URL, no `cf-mitigated` (15)
- 2× unsigned `POST` `www.mypantryhub.com/api/webhooks/stripe` → 400, no `cf-mitigated`
- 2× unsigned `POST` `www.mypantryhub.com/api/webhooks/resend` → 400, no `cf-mitigated`
- 2× unsigned `POST` `mypantryhub.com/api/webhooks/stripe` → 301 to www, no `cf-mitigated`
- 2× unsigned `POST` `mypantryhub.com/api/webhooks/resend` → 301 to www, no `cf-mitigated`

### OVH — 2:56:46 PM CT — 38 requests, 0 challenges, 0 curl failures

Same 38-request matrix, same statuses: www pages 200, bare-domain 301 to www, www webhooks 400, bare-domain webhooks 301 to www. No `cf-mitigated`, no 403.

Combined: 76 requests, 0 challenges, 0 403s.

## Acceptance
- `curl -sI https://www.mypantryhub.com/` returns 200 with no `cf-mitigated` header. **Met** (5/5 Mini, 5/5 OVH).
- `curl -X POST https://www.mypantryhub.com/api/webhooks/stripe` reaches the backend (400/401 signature error, not a CF 403). **Met** (and the Resend webhook too).
- robots.txt and sitemap.xml return 200 to curl on www (bare domain 301s to www). **Met**.
- Stripe: no billing events since 2026-12-03 00:00 CT, so no failed deliveries to review (see the 2:45 PM CT recheck).
