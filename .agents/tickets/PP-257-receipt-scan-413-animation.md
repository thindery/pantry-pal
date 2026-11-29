# PP-257: Receipt Take Photo 413 and Lens-style scanning animation

**Status:** ✅ Done
**Priority:** P1
**Phase:** User-reported
**Created:** 2026-11-29
**Depends on:** PP-256
**Blocks:** —

---

## Problem

After PP-256, a full-resolution Android Chrome Take Photo of a long receipt failed with `Scan failed: Request failed (413)`.

OVH central Docker nginx (`/opt/nginx/conf.d/pantry-pal.conf`, copied from `deploy/nginx/pantry-pal.conf`) has no `client_max_body_size`, so the default 1MB limit applies. Nginx error log (2026-11-29, 3:38 PM CT): `client intended to send too large body: 3802792 bytes` on `POST /api/receipts/scan` → HTTP 413. The FastAPI 10MB decoded-image cap and the Next.js rewrite proxy default (10MB) were not the limiter for this request (~3.6MB).

Tylor also wants a Google Lens–style “reading the image” animation while the scan is pending: glowing dots fly around, then converge on the receipt’s edges and text lines.

## Behavior

- Client downscales/compresses the photo before upload (max long edge 2400px, JPEG ~0.85) so tall receipts stay readable and typical payloads stay well under the limit.
- Nginx `client_max_body_size 20m` on www.mypantryhub.com; Next.js `experimental.proxyClientMaxBodySize` 20mb; FastAPI receipt image cap 20MB. Safety net if compression is skipped or a larger file is sent.
- While the scan request is pending, overlay the preview with glowing particles that swarm into the receipt outline/edges and text lines, looping gently. Pure canvas/CSS, no new dependencies, respects `prefers-reduced-motion`, stays light on mobile.

## Acceptance Criteria

- [x] 413 cause identified (nginx 1MB default) from OVH logs
- [x] Client compresses receipt images before upload
- [x] Server/proxy limits raised to 20MB in repo nginx + Next.js proxy + FastAPI
- [x] Lens-style scan overlay while pending; reduced-motion fallback
- [x] Shipped; `https://www.mypantryhub.com/build-id.txt` shows `64ee37d`
- [x] Smoke: an 8,388,621-byte POST to `/api/receipts/scan` via local nginx returned 307 (sign-in), not 413

## Shipped

- ✅ Live Nov 29, ~3:53 PM CT, build `64ee37d` ([#188](https://github.com/thindery/pantry-pal/pull/188)). CI green. Local `npm run check`: 437 frontend tests passed; pytest 685 passed, 63 skipped.
- Cause: central nginx vhost had no `client_max_body_size` (default 1MB). Log at 3:38 PM CT: `client intended to send too large body: 3802792 bytes` on `POST /api/receipts/scan` → 413.
- The first deploy copied the 20MB vhost but skipped reload because `COMPOSE_PROJECT_NAME=pantry-pal` made `docker compose -f /opt/nginx/... exec` miss the nginx container. Reloaded at 3:55 PM CT after `nginx -t` (backup `pantry-pal.conf.bak-20261129155057`). Deploy script now uses `docker exec nginx`.
