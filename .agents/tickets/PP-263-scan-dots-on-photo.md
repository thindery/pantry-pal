# PP-263: Receipt loader dots must stay on the photo, not the page

**Status:** ✅ Done / Live
**Priority:** P1
**Phase:** Receipt scan
**Created:** 2026-11-29
**Depends on:** PP-260
**Blocks:** —
**Doc:** —

---

## Problem

Tylor watched the PP-260 loader-proof video (~6:27 PM CT) and said the dots were at the top of the website, not over the receipt photo. Required: particles must start on the photo's edges and move in to settle on the receipt text rows (the target of the earlier PP-257 static dots), then glow, and loop while the scan is pending.

## Behavior

- The particle canvas is absolutely positioned over the rendered receipt `<img>`'s displayed content rect (`object-fit: contain` letterboxing included) and clipped to that box.
- Dots spawn along the photo's edges, drift/swirl inward, settle onto text-row anchors sampled from the image, glow, and loop.
- Hunt-phase positions are clamped to the photo. Canvas coordinates are local to that frame (wrapper offset subtracted; not page space; not natural-image pixels).
- `requestAnimationFrame` keeps running after the image loads. Genuine `prefers-reduced-motion` still shows the label only.

## Acceptance Criteria

- [x] All dots stay inside the displayed photo bounds (not the page heading, not the letterbox gutters)
- [x] At the start of a cycle, dots appear near the photo edges
- [x] In focus/glow they sit on sampled text rows
- [x] Proven locally with Playwright Pixel 5, Choose File, delayed scan route, screenshots at 0.5s / 2s / 4s / 6s / 8s inspected, plus a video
- [x] Unit tests for content-rect mapping (letterbox + wrapper offset) and clamping
- [ ] Shipped; `https://www.mypantryhub.com/build-id.txt` matches the merge commit

## Notes

Local proof (do not commit): `/Users/thindery/projects/pantry-pal/.agents/tmp-loader-proof-v2/`
Video: `loader-proof.webm`. Inspected frames: `02-scan-0p5s.png`, `02-scan-2s.png`, `02-scan-4s.png`, `02-scan-6s.png`, `02-scan-8s.png` (plus 10s). See `INDEX.txt`.

Shipped: merge `22c9749` [#200](https://github.com/thindery/pantry-pal/pull/200), live Nov 29, ~7:00 PM CT. `https://www.mypantryhub.com/build-id.txt` = `22c9749`.
