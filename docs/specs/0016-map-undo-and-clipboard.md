# 0016 Map Undo, Map selection and Map clipboard

Status: approved 2026-11-29
Source: user request 2026-11-29 ("Make an undo and copy paste function for the map."). Settled in a grilling session the
same day; terms in GLOSSARY.md (Map selection, Map undo, Map clipboard).

## Problem Statement
Every Map edit saves at once and nothing can be taken back. A wrong drag, an accidental Delete or a bad cut means
redrawing by hand. The DM also can't reuse what they've drawn: a room, a tree line or a set of guard Tokens has to be
drawn again for every copy, on this Map or another. And the Select tool picks one thing at a time, so moving or deleting
a whole room (its Shapes, Markers and Tokens) means doing each piece separately.

## Solution
- **Map undo**: Cmd/Ctrl+Z takes back the DM's last Map edit on the Map in view; Cmd+Shift+Z or Ctrl+Y redoes it. Undo
  and Redo are also text actions in the Map toolbar, disabled when there is nothing to do, with a tooltip naming the step
  ("Undo Move Area"). Each Map keeps its own last 100 steps until the app reloads. Only edits made with the Map panel's
  own tools and editors are steps; changes from elsewhere (an Encounter adding or removing Tokens, another tab, a
  Location delete renaming a Marker) are never undone and never overwritten by an undo.
- **Map selection**: in the Select tool, a click selects one thing (as today), Shift-click adds or removes one, and a
  Shift-drag on empty Map draws a box that selects everything fully inside it (locked Areas skipped). A plain drag on
  empty Map still pans. Several selected things can be copied, cut, deleted, dragged, nudged with the arrow keys and
  scaled with one scale box, together. The side editor shows "N selected (2 Areas, 1 Marker)" with a Row menu (Copy,
  Cut, Delete) instead of a single-item editor.
- **Map clipboard**: Cmd/Ctrl+C copies the selection, Cmd/Ctrl+X cuts it, Cmd/Ctrl+V pastes it onto the Map in view,
  centred on the pointer (or the view centre if the pointer is off the Map), as the new selection. The clipboard lives
  in this window and works across Maps and Campaigns. Copies are free-standing: Tokens become free Tokens with their
  current name, Areas and Markers lose their Location link, and the Party Token is never copied.

## User Stories
1. As a DM, I want Cmd/Ctrl+Z to take back my last Map edit, so that a slip costs me nothing.
2. As a DM, I want to press it repeatedly to step further back, so that I can unwind several mistakes.
3. As a DM, I want Cmd+Shift+Z or Ctrl+Y to redo, so that I can recover an undo I didn't mean.
4. As a DM, I want a new edit after undoing to clear the redo steps, so that redo never replays something stale.
5. As a DM, I want drawing a Line, Shape, Route or Area to be undoable, so that a bad drawing disappears in one key.
6. As a DM, I want moving a Line, Shape, Area, Marker, Token or the Party Token to be undoable, so that a mis-drag snaps back.
7. As a DM, I want dragging a single point and scaling to be undoable, so that I can experiment with shapes.
8. As a DM, I want cuts (Subtract shape, Holes, Notches) and Hole removal to be undoable, so that I can try a cut safely.
9. As a DM, I want deletes to be undoable, so that an accidental Delete or Backspace is harmless.
10. As a DM, I want editor changes (name, kind, colour, Priority, segment types, Locked, Make/Unmake area or route) to be undoable, so that the editors are as safe as the tools.
11. As a DM, I want typing a name to count as one step, not one per letter, so that undo is useful after renaming.
12. As a DM, I want one drag (or one arrow-key nudge) to be one step, so that undo matches what I did.
13. As a DM, I want an undone Party Token move to put the party's location back too, so that Map and location agree.
14. As a DM, I want undo to leave alone Tokens an Encounter added or removed, so that undo never breaks my combat.
15. As a DM, I want undo to leave alone edits from another tab, so that undo never throws away work done elsewhere.
16. As a DM, I want a step whose items were changed or deleted elsewhere to be skipped rather than resurrect stale data, so that undo stays predictable.
17. As a DM, I want each Map to keep its own undo steps while I switch between Maps, so that undo always means "on this Map".
18. As a DM, I want the items an undo or redo touched to become selected, so that I can see what changed.
19. As a DM, I want the view to pan to them only if none are on screen, so that undo doesn't jump around needlessly.
20. As a DM, I want undo never to change the zoom, so that I keep my place.
21. As a DM, I want Cmd/Ctrl+Z while drawing an unfinished Line to remove its last point, so that I can fix a misclick mid-line.
22. As a DM, I want Undo and Redo text actions in the Map toolbar with a tooltip naming the step, so that I can see what will happen and use a mouse.
23. As a DM, I want Cmd/Ctrl+Z inside a text field to undo my typing there, not the Map, so that fields behave normally.
24. As a DM, I want the undo keys listed in the ? dialog, so that I can find them.
25. As a DM, I want Shift-click to add or remove one item from the selection, so that I can pick several things.
26. As a DM, I want Shift-drag on empty Map to draw a selection box, so that I can grab a whole room at once.
27. As a DM, I want the box to take only things fully inside it, so that a big background Area isn't grabbed.
28. As a DM, I want locked Areas skipped by the box (but Shift-clickable), so that my locked base terrain stays put.
29. As a DM, I want plain drag on empty Map to keep panning, so that nothing I know changes.
30. As a DM, I want Esc to drop the whole selection, so that I can start over.
31. As a DM, I want dragging any selected item to move the whole selection, Tokens still snapping to squares, so that a room moves as one.
32. As a DM, I want arrow keys to nudge the whole selection, so that I can make small exact moves.
33. As a DM, I want one scale box around the whole selection, so that I can resize a room with its contents.
34. As a DM, I want Markers and Tokens in a scaled selection to move but keep their size (Tokens snapping on release), so that they stay readable and on the grid.
35. As a DM, I want Delete/Backspace to delete the whole selection, so that clearing a room is one key.
36. As a DM, I want the side editor to show "N selected" with a count by kind and a Row menu, so that I know what I'm about to act on.
37. As a DM, I want Cmd/Ctrl+C to copy the selection, so that I can reuse it.
38. As a DM, I want Cmd/Ctrl+X to cut it, so that I can move things to another Map.
39. As a DM, I want Cmd/Ctrl+V to paste centred on the pointer, so that copies land where I'm looking.
40. As a DM, I want a paste with the pointer off the Map to land at the view centre, so that the key always does something visible.
41. As a DM, I want pasted things to keep their layout relative to each other, so that a room pastes as a room.
42. As a DM, I want pasted Tokens to snap to squares, so that they behave like Tokens.
43. As a DM, I want to paste onto another Map, even in another Campaign, so that I can reuse a dungeon room or a village.
44. As a DM, I want to paste several times, so that I can stamp out repeats.
45. As a DM, I want pasted Tokens to be free Tokens with their current name, so that a copy never joins my Encounter.
46. As a DM, I want pasted Areas and Markers unlinked from Locations, so that a copied village isn't mistaken for the real one.
47. As a DM, I want the Party Token never copied, so that a Map never has two.
48. As a DM, I want pasted Markers to keep their Priority and appear as they did when copied, so that a pasted town doesn't fade early.
49. As a DM, I want the pasted things to become the selection, so that I can drag them into place straight away.
50. As a DM, I want paste, cut and multi-delete each to be one undo step, so that a bad paste is one key away from gone.
51. As a DM, I want Cmd/Ctrl+C/X/V in a text field to keep working on text, so that editing names is unaffected.
52. As a DM, I want Copy, Cut and Paste to do nothing (and paste to say nothing is copied) rather than fail, so that the keys are always safe.

## Implementation Decisions
- **One write seam**: every Map panel edit already goes through the panel's single `change(fn)` wrapper around
  `updateMap`. Undo hooks in there: a step is recorded by comparing the Map record before and after `fn`, per item.
- **Per-item steps, not snapshots**: a step is `{label, before, after}` where before/after hold only the touched Lines,
  Markers, Tokens (by id) and the Party Token (and the Campaign's party location when it changed). Undo writes `before`
  back for those items only; redo writes `after`. An item counts as "changed elsewhere" if its current value no longer
  equals the step's expected value; such a step is skipped (dropped from the stack) and undo moves on to the next.
- **History module**: a new pure Map-history module (diff a record into a step, apply/invert a step, conflict check,
  100-step cap, label) tested alone like geometry.ts, plus a small in-memory per-window store keyed by Map id (cleared
  on reload). `change` takes an optional step label; field editors pass a grouping key so consecutive writes to the same
  field of the same item within a short pause, or until blur, merge into one step.
- **Drags** (move, point drag, scale, group drag, Token drag, Party Token drag) record one step on release, not per frame.
  Live previews already stay local until release, so this falls out of the existing save-on-release.
- **Party location**: Party Token moves that change the party location record the old and new location in the step;
  undo/redo restore it through the existing party-location write.
- **Selection model**: the panel's separate single selections (Line, Marker, Token) become one Map selection: a set of
  `{kind, id}` (kinds Line, Marker, Token, Party Token). With one item, all of today's behaviour (Line editor, segment
  pick, Holes, Subtract shape, point handles, single scale box) is unchanged. With more than one, single-item editing
  tools are hidden and the "N selected" summary shows.
- **Box select**: Shift + pointer down on empty Map (or on an unselected fill, which today pans) starts a box in screen
  space; items are taken if their whole bounds (Line points incl. Hole points; Marker point; Token square) lie inside.
  Locked Areas are skipped. Faded/culled items (not drawn at this zoom) are not taken.
- **Group transform**: a pure helper moves or scales a selection: Lines by every point, Markers by their point, Tokens by
  their square centre then snapped to a square on release. Group scale reuses the Scale Lines and Areas maths
  (uniform, about the box centre, unsnapped for drawn things) on the union box. Built: a moved selection that holds a Token or the Party Token moves by whole squares (keeps the layout exact); otherwise it snaps like an Area drag. The panel's "Add tokens for all combatants" button is a Map edit, so it is undoable.
- **Clipboard**: an in-memory module-level clipboard (this window only) holding deep copies with positions relative to
  the selection's bounds centre, plus the px-per-square at copy time. Paste gives new ids, centres on the pointer's
  world point (else view centre), drops `combatantId` and `locationId`, never includes the Party Token, and offsets each
  Marker's `placedAt` by the zoom difference so Priority fading looks as it did when copied.
- **Keys**: registered through the shortcut registry with the panel's claim mechanism: Meta+Z / Ctrl+Z undo,
  Meta+Shift+Z / Ctrl+Y redo, Meta/Ctrl+C, X, V. Ignored while typing (browser text undo/copy wins) and while a dialog
  is open, like every other shortcut. Listed in the ? dialog.
- **Undo mid-draw**: while a draft Line has points, undo removes the last point and records nothing.
- **Toolbar**: Undo and Redo are `button.text-action`s; no new boxed buttons (spec 0015).
- No DB or record-shape change.

## Testing Decisions
- Test external behaviour only: what the DM sees on the Map and in the editors after keys and clicks, and what a reload
  shows; never the step objects themselves except in the pure module tests.
- Pure module tests (like geometry.ts / areas.ts tests): diff/apply/invert of steps, conflict skip, 100-step cap,
  field-edit grouping, group move/scale with Token snapping, clipboard relative placement, link and Party Token
  stripping, Marker placedAt adjustment.
- Whole-app tests on in-memory IndexedDB, driven like a user (prior art: MapFade.test.tsx, MapEncounter.test.tsx,
  ScaleHandles tests): draw then undo/redo; delete then undo; edit a name then undo (one step); undo leaves an
  Encounter-added Token alone; Party Token move undo restores party location; Shift-click selection and the summary;
  copy/paste between two Maps with links stripped; cut + paste; undo keys ignored inside a text field.
- Playwright (pointer drags only): Shift-drag box selection, group drag, group scale, paste at the pointer; prior art
  e2e/map-scale-handles.spec.ts and e2e/map-helpers.ts.

## Out of Scope
- Undo outside the Map (Party, Combat, Prep, World lists).
- Undo surviving a reload, or shared across tabs.
- System clipboard / pasting between browser tabs or into other apps.
- Setting a shared field (colour, Priority) across a multi-selection.
- Duplicate (Cmd+D), select all (Cmd+A), rotate, align or group as a saved thing.
- Undoing Map create, rename or delete, and Map settings (Show grid, Snap to grid).

## Further Notes
- Open: whether a multi-selection may include the Party Token for group drag (assumed yes; it is excluded only from
  copy/cut).
- The pre-existing battle-map ruler e2e failure is unrelated.
