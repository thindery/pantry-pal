# PP-257: Receipt Take Photo 413 and Lens-style scanning animation

**Status:** 🚧 In progress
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

- [ ] 413 cause identified (nginx 1MB default) from OVH logs
- [ ] Client compresses receipt images before upload
- [ ] Server/proxy limits raised to 20MB in repo nginx + Next.js proxy + FastAPI
- [ ] Lens-style scan overlay while pending; reduced-motion fallback
- [ ] Shipped; `https://www.mypantryhub.com/build-id.txt` shows the new commit
- [ ] Smoke: a large (~8–10MB) POST to `/api/receipts/scan` is not 413 (401 without auth is OK)
