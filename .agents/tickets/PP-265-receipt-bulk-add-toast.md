# PP-265: One toast for receipt Confirm & Add All

**Status:** ✅ Done — live at `4b85bf7`
**Priority:** P1
**Phase:** Receipt scan
**Created:** 2026-11-29
**Depends on:** —
**Blocks:** —
**Doc:** —

---

## Problem

Tylor (8:07 PM CT) after Confirm & Add All on a 15-item receipt: one green toast per item ("Added Frozen Cut Okra to inventory", "Added Double Dunker to inventory", and so on) plus "Successfully added … to inventory!", which flooded the screen. He wants one alert like "Added x and 14 more.."

Root cause: `handleAddScannedItems` calls `handleCreateItem` for each new row, and that helper always toasts. The bulk path then toasts again with "Successfully added N item(s) to inventory!".

## Behavior

- Bulk add from the receipt scanner shows ONE toast:
  - 1 item: `Added X to inventory`
  - 2+ items: `Added X and N more to inventory` (2 items → `Added X and 1 more to inventory`)
- Partial failures are reported in that same error toast: `Added X and N more to inventory. Couldn't add: A, B`. All-failed: `Couldn't add: A, B`.
- Per-item success and error toasts are suppressed only for this bulk path (`silent: true`). Single manual adds keep `Added X to inventory`.

## Acceptance Criteria

- [x] Confirm & Add All of 15 items shows one toast: `Added <first> and 14 more to inventory`
- [x] One item: `Added X to inventory`
- [x] Two items: `Added X and 1 more to inventory`
- [x] Partial failures collapse into one error toast
- [x] Manual / single add still toasts per item
- [x] Shipped and live build-id verified (`4b85bf7`, [#202](https://github.com/thindery/pantry-pal/pull/202))
