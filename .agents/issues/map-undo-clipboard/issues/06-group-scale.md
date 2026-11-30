# 06: Group scale box

**What to build:** With several things selected, one dashed scale box with four corner handles surrounds the whole selection; dragging a corner scales it uniformly about the box centre (spec 0014 maths), live, saved on release as one undo step. Lines, Shapes, Routes and Areas (Holes too) scale; Markers and Tokens move with the scale but keep their size, Tokens snapping to a square on release. Esc mid-drag cancels. See spec 0016.

**Blocked by:** 05

**Status:** done (not committed)

- [x] Group-scale helper tests (points scale, Markers/Tokens move and keep size, Token snap)
- [x] Playwright: grow and shrink a selection of a Shape, Marker and Token; undo restores it
- [x] Follow-up from 05: holding an arrow key keeps nudging the group; a held press is one undo step (whole-app test)
