# 03: Centre and radius handles

**What to build:** A lone selected Circle shows a centre handle (a dot at its centre: dragging it moves the whole Circle, unsnapped, live, saved on release as one undo step, Esc cancels) and one radius handle on its edge instead of the dashed scale box (multi-selections keep the scale box). Dragging it changes the radius live with the centre fixed, shows the radius (ft/mi), saves on release as one undo step, Esc mid-drag cancels, minimum size in screen px as for scale handles. See spec 0017.

**Blocked by:** 01

**Status:** done (not committed)

- [x] Playwright: the handle grows and shrinks the Circle; Esc cancels; undo restores the radius
- [x] Playwright: dragging the centre handle moves the Circle (radius unchanged); Esc cancels; undo puts it back
- [x] A lone Circle shows no scale box; a multi-selection with a Circle still does
