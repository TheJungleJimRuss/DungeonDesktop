# 04: Circle editor

**What to build:** The Line editor for a Circle shows its radius (read-only, ft/mi) and one outline control, plain or wall, in place of the per-segment controls; clicking a segment on the canvas edits the whole outline. Its Row menu adds Turn into Shape: replaces it with an ordinary 32-point Shape (segments keep the Circle's kind, `circle` dropped), one undo step, after which points can be dragged and segments set to doors. See spec 0017.

**Blocked by:** 01

**Status:** done (not committed)

- [x] Unit test: Turn into Shape (32 points on the circle, kinds kept, no `circle`)
- [x] Whole-app: radius shown; plain/wall control sets every segment; Turn into Shape then undo
- [x] Canvas segment click on a Circle edits the whole outline
