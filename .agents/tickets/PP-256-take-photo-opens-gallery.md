# PP-256: Take Photo on Scan Receipt opens the gallery, not the camera

**Status:** ✅ Done
**Priority:** P1
**Phase:** User-reported
**Created:** 2026-11-29
**Depends on:** —
**Blocks:** —

---

## Problem

On Android Chrome at mypantryhub.com, the Scan Receipt page (from /dashboard) shows a green **Take Photo** button and a grey **Choose File** button. Tapping **Take Photo** only opens the gallery, not the camera. Tylor reported this on 2026-11-29.

Both buttons were wired to one hidden `<input type="file" accept="image/*">` with no `capture` attribute, so the browser treated them as a file/gallery picker.

## Behavior

- **Take Photo** uses a dedicated file input with `accept="image/*"` and `capture="environment"` so the phone opens the rear camera.
- **Choose File** uses a separate file input with `accept="image/*"` and no `capture`, so it still opens the gallery/file picker.
- Everything else on the scan flow stays the same.

## Acceptance Criteria

- [x] Take Photo and Choose File no longer share a single file input
- [x] The Take Photo input has `accept="image/*"` and `capture="environment"`
- [x] The Choose File input has `accept="image/*"` and no `capture`
- [x] Shipped to production; `https://www.mypantryhub.com/build-id.txt` shows `5686c53`
- [x] Deployed JS includes `capture="environment"` (`/_next/static/chunks/3y0s54_g18c9g.js`)

## Shipped

- ✅ Live Nov 29, ~3:20 PM CT, build `5686c53` ([#186](https://github.com/thindery/pantry-pal/pull/186)). CI green. Local `npm run check`: 685 passed, 63 skipped.
- Cause: both buttons pointed at one hidden file input with no `capture`, so Android Chrome opened the gallery.
- Fix: dedicated camera input (`accept="image/*"` `capture="environment"` `id="receipt-camera-input"`) for Take Photo; separate gallery input (no `capture`, `id="receipt-file-input"`) for Choose File.
