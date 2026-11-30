# 01: Map undo and redo core

**What to build:** Cmd/Ctrl+Z undoes the DM's last Map edit on the Map in view; Cmd+Shift+Z / Ctrl+Y redoes. Every edit made through the Map panel's single save path (draw, point drag, move, scale, cut, Hole removal, delete, editor changes, Token and Party Token moves) becomes one step holding only the touched items' before/after. Undo/redo write back only those items; a step whose items no longer match what it expects (changed elsewhere: Encounter, other tab) is skipped. Per-Map history in this window, 100-step cap, cleared on reload; a new edit clears redo. While an unfinished Line has points, undo removes the last point. Undo and Redo appear as text actions in the Map toolbar, disabled when empty, tooltip naming the step. Keys listed in the ? dialog; ignored while typing or with a dialog open. See spec 0016.

**Blocked by:** None (can start immediately)

**Status:** done (not committed)

- [x] Pure Map-history module with its own tests (diff, apply, invert, conflict skip, cap, labels)
- [x] Draw / move / delete / cut / editor change each undo and redo in whole-app tests; a reload shows the undone state
- [x] Undo leaves an Encounter-added Token and another write's changes alone
- [x] Undo mid-draw removes the last point; Cmd+Z in a text field does not touch the Map
- [x] Toolbar Undo/Redo text actions with step tooltips; keys in the ? dialog
