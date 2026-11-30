# PP-264: Restore static receipt-scan dots (no motion)

**Status:** Ready to merge (proven locally)
**Priority:** P1
**Phase:** Receipt scan
**Created:** 2026-11-29
**Depends on:** PP-257, PP-263
**Blocks:** —
**Doc:** —

---

## Problem

Tylor (7:47 PM CT) said he does not like the moving/hunting/orbiting loader. He wants the original static green glowing dots from the 5:22 / 4:04 PM screenshots (PP-257 era, build `64ee37d`): dots sitting still on the receipt's text rows and edges, with the "Reading your receipt…" pill. No flying, orbiting, or hunting.

## Behavior

- Restore the PP-257 static-dot look (`drawStatic`): dots placed on sampled text-row and edge points, sitting still. No wander/orbit/hunt/focus/glow loop. No opacity twinkle (PP-257's static path had none).
- Keep the PP-263 fix that locks and clips the particle canvas to the rendered `<img>` object-fit:contain content rect, so dots stay on the photo, not the page heading or letterbox gutters.
- Keep the overlay visible for the whole pending scan on both Take Photo (camera) and Choose File.

## Acceptance Criteria

- [x] Dots are static (same positions across timed screenshots)
- [x] Dots sit on the receipt photo's text rows / edges, inside the displayed image content box
- [x] "Reading your receipt…" pill is shown while pending
- [x] Overlay stays up for the entire pending request (camera and Choose File share this path)
- [x] Proven locally with Playwright; frames opened and inspected
- [ ] Shipped and live build-id verified
