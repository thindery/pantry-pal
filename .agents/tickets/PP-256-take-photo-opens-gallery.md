# PP-256: Take Photo on Scan Receipt opens the gallery, not the camera

**Status:** 🚧 In progress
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

- [ ] Take Photo and Choose File no longer share a single file input
- [ ] The Take Photo input has `accept="image/*"` and `capture="environment"`
- [ ] The Choose File input has `accept="image/*"` and no `capture`
- [ ] Shipped to production; `https://www.mypantryhub.com/build-id.txt` shows the new commit
- [ ] Deployed JS includes `capture="environment"`
