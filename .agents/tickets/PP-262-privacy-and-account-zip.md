# PP-262: Publish price-history privacy wording and add an account ZIP

**Status:** ✅ Done
**Priority:** P2
**Phase:** Receipt price history
**Created:** 2026-11-29
**Depends on:** PP-261
**Blocks:** —
**Doc:** `.agents/docs/price-history.md`

---

## Problem

Tylor approved two follow-ups to PP-261 (6:06 PM CT; t155u: “Do both. Use receipt first and fallback to account zip”):

1. Publish the exact drafted “Grocery price history.” paragraph on `/privacy`.
2. Add an optional account ZIP in Account settings, and use it when a receipt has no ZIP.

## Behavior

- Add the approved grocery-price-history paragraph to `/privacy` verbatim. Keep `hello@mypantryhub.com` if that is already the privacy contact (it is: `PRIVACY_EMAIL` on the privacy page). Update the policy’s last-updated date.
- Account page: optional, editable 5-digit US ZIP, stored on the user profile (migration 040). Prefill the field from the saved weekly-ads ZIP when the profile has none; do not auto-save until the user saves.
- Observation ZIP order: receipt header ZIP, then account ZIP, then weekly-ads ZIP, else null.

## Acceptance Criteria

- [x] `/privacy` contains the approved paragraph verbatim; last-updated date is current; contact remains `hello@mypantryhub.com`
- [x] `user_profiles` migration (040) + rollback
- [x] GET/PUT `/api/profile` with 5-digit validation; empty clears the ZIP
- [x] Account settings ZIP field, prefilled from weekly-ads ZIP when unset
- [x] Tests for ZIP cascade, validation, and privacy wording
- [x] PP-261 marked live at `5b81060` (#195)
- [x] Shipped; `https://www.mypantryhub.com/build-id.txt` matches the merge commit
- [x] `/privacy` is console-clean (no React #418 hydration mismatch)

## Shipped

- Live 2026-11-29, ~6:21 PM CT, build `20611e1`, [#198](https://github.com/thindery/pantry-pal/pull/198).
- Follow-up: deterministic `/privacy` copy (static last-updated string, `\u2019` apostrophes, mailto for the privacy email), legal copy no longer hydrates through `RevealOnScroll`, static footer `COPYRIGHT_YEAR`. Docs mark this ticket live.
