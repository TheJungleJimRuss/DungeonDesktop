# 03: Map selection: Shift-click, summary, group delete

**What to build:** The Map's separate Line/Marker/Token selections become one Map selection (Lines of every kind, Markers, Tokens, the Party Token). A click selects one thing exactly as today (all single-item editors, segment pick, Holes, Subtract shape, scale box unchanged). Shift-click in the Select tool adds or removes one item. With several selected, the side editor shows "N selected (2 Areas, 1 Marker)" with a Row menu (Delete now; Copy/Cut arrive in 07), single-item tools hide, Delete/Backspace deletes all of them as one undo step, and Esc drops the whole selection. See spec 0016.

**Blocked by:** 01

**Status:** done (not committed)

- [x] Existing Map tests still pass unchanged (single selection behaves as before)
- [x] Shift-click adds and removes; summary counts by kind
- [x] Group Delete is one undo step; Esc clears the selection
