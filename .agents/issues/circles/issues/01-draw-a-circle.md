# 01: Draw a Circle

**What to build:** The Circle tool (toolbar button next to Draw, key C, listed in the ? dialog). Press at the centre, drag out the radius: live preview and a radius label in ft (mi from 1,000 ft), never snapped. Release saves a Circle (a closed MapLine with `circle: {x, y, r}` in squares and a derived 64-point outline in `points`, segments all plain) as one undo step, returns to Select with it selected; Shift keeps the tool; Esc mid-drag cancels; a click or a radius under a few screen px makes nothing. Circles draw as a true `<circle>` at every zoom (anchor-relative, far-zoom drawing units), fade and cull like Shapes, and are found by Find / Fit all. See spec 0017.

**Blocked by:** None (can start immediately)

**Status:** done (not committed)

- [x] Pure outline helper with unit tests (64 points, all at radius r, closed)
- [x] C picks the Circle tool (whole-app test); ? dialog lists it; keys.test updated
- [x] Playwright: drag draws a Circle with the radius label; release selects it; Shift keeps the tool; Esc cancels; tiny drag makes nothing; undo removes it
- [x] Rendered as a `<circle>`, not a path
