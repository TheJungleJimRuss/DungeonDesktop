# 02: Move, scale and copy Circles

**What to build:** Every path that transforms a Line keeps a Circle round and its `circle` field and `points` in agreement: dragging it, nudging, multi-selection move and scale box, paste (repositioned and scaled), undo/redo. Route this through the existing point-mapping funnel (the move/scale helpers for Lines) so moveItems, scaleItems and the clipboard need no Circle branches. Point handles are never shown for a Circle. See spec 0017.

**Blocked by:** 01

**Status:** done (not committed)

- [x] Unit tests: moving and scaling a Circle keep `circle` and `points` consistent (points regenerated from circle)
- [x] Whole-app: copy/paste a Circle keeps it a Circle; undo of a move restores it
- [x] Playwright: a Circle in a box selection moves and scales with the rest
- [x] No point handles on a selected Circle
