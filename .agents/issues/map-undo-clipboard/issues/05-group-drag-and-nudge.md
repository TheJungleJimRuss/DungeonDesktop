# 05: Group drag and arrow nudge

**What to build:** Dragging any item of a multi-item Map selection moves the whole selection together, live, saved on release as one undo step; Tokens and the Party Token snap to squares, drawn things follow the usual snapping. Arrow keys nudge the whole selection by one shown-grid step (one square for Tokens), each nudge one step. A pure group-transform helper does the moving. See spec 0016.

**Blocked by:** 03

**Status:** done (not committed)

- [x] Group-transform helper tests (move Lines, Markers, Tokens with snapping)
- [x] Arrow nudge moves all selected and undoes in one step (whole-app test)
- [x] Playwright: group drag moves a Shape, a Marker and a Token together
