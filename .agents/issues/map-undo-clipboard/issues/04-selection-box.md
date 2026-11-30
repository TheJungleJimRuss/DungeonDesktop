# 04: Shift-drag selection box

**What to build:** In the Select tool, Shift + drag starting on empty Map (or an unselected fill) draws a selection box; on release everything drawn at this zoom and fully inside it is selected (Line points including Hole points, Marker point, Token square). Locked Areas are skipped (Shift-click still adds them). A plain drag still pans. Shift-drag adds to the current selection. See spec 0016.

**Blocked by:** 03

**Status:** done (not committed)

- [x] Pure "fully inside" test helper with tests (Lines, Areas with Holes, Markers, Tokens, locked skipped)
- [x] Playwright: Shift-drag box selects a room's Shapes, Markers and Tokens, not the big background Area; plain drag still pans
