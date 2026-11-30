# 0017 Circles

Status: approved 2026-11-29
Source: user request 2026-11-29 ("Add circle and rectangle tools on the map."). Settled in a grilling session the same
day: rectangles were dropped, so only circles are built. The new term (Circle) is in GLOSSARY.md.

## Problem Statement
The Map's only drawing tool is Draw, which places Line points one click at a time. A round tower, a pond, a ritual
circle or a blast radius has to be faked with many clicks, comes out lumpy, and can't be resized without dragging each
point.

## Solution
- A **Circle tool** (key C) sits in the Map toolbar next to Draw. Press at the centre and drag out the radius. A live
  preview shows the circle and its radius in ft (mi from 1,000 ft) from the 5 ft base square. Neither the centre nor the
  radius snaps to the grid. On release the DM is back in Select with the new Circle selected; holding Shift keeps the
  Circle tool. Esc during the drag cancels it. A press without a drag, or a radius under a few screen pixels, makes
  nothing.
- A **Circle** is a Shape that stays a true circle. It is drawn as a real circle at every zoom, never as a polygon.
- When a Circle is selected on its own, it shows a **centre handle** (a dot at its centre) and one **radius handle** on
  its edge instead of the dashed scale box. Dragging the centre handle moves the whole Circle (unsnapped, live, saved on
  release, Esc cancels). A Circle Area also moves by dragging its fill, as any Area does.
  Dragging the handle changes the radius live, keeps the centre fixed and saves on release; Esc mid-drag cancels. In a
  multi-item Map selection it moves and scales with the selection like anything else.
- The Line editor for a Circle shows its radius and a single outline control, **plain or wall**. It has no per-segment
  types and no doors, and a click on the canvas edits the whole outline. Its Row menu adds **Turn into Shape**, which
  replaces it with an ordinary 32-point Shape whose points can be dragged and whose segments can be doors.
- A Circle can be **Made area** (and unmade), take **Holes** (it stays a Circle), and **cut other Areas** as a cutter.
  A cut that would make a **Notch** in a Circle Area turns it into an ordinary Shape, and the Notch confirm the DM
  already sees says so.
- Map undo, Map selection, the Map clipboard, moving, deleting, Find, Fit all and fading by size all treat a Circle like
  any other Shape.

## User Stories
1. As a DM, I want a Circle tool in the Map toolbar, so that I can draw round things without clicking points.
2. As a DM, I want the C key to pick the Circle tool, so that I can switch to it as fast as the other tools.
3. As a DM, I want to press at the centre and drag out the radius, so that I can place the circle exactly where I mean.
4. As a DM, I want a live preview while I drag, so that I can see the circle before committing.
5. As a DM, I want the radius shown in ft (mi when large) while I drag, so that I can draw a 20 ft blast radius or a 1 mi lake.
6. As a DM, I want circles not to snap to the grid, so that the radius I drag is the radius I get.
7. As a DM, I want to be back in Select with the new Circle selected after I release, so that I can style it at once.
8. As a DM, I want Shift held on release to keep the Circle tool, so that I can draw several circles in a row.
9. As a DM, I want Esc mid-drag to cancel the circle, so that a bad start costs nothing.
10. As a DM, I want a click without a drag to make nothing, so that stray clicks don't litter the Map with dots.
11. As a DM, I want the Circle to stay perfectly round at every zoom, so that it never looks like a polygon.
12. As a DM, I want a single radius handle on a selected Circle, so that I can resize it without it drifting off its centre.
13a. As a DM, I want to drag a selected Circle by a handle at its centre, so that I can place its centre exactly (a tower on a hilltop, a blast on a square).
13. As a DM, I want the radius handle to show the radius while I drag it, so that I can size it to a number.
14. As a DM, I want Esc mid-resize to put the radius back, so that I can abandon a resize.
15. As a DM, I want a Circle in a multi-item selection to move and scale with the rest, so that a whole room with a round tower moves as one.
16. As a DM, I want to make a Circle's outline a wall, so that a round tower reads as walled.
17. As a DM, I want the Line editor to show the Circle's radius, so that I know its size at a glance.
18. As a DM, I want to Make area from a Circle, so that a pond or a stone circle can be a named, coloured Area.
19. As a DM, I want to unmake a Circle Area, so that it goes back to a plain Circle.
20. As a DM, I want to cut a Hole in a Circle Area and keep it round, so that I can draw an island in a round lake.
21. As a DM, I want to use a Circle as a cutter on another Area, so that I can cut a round clearing out of a forest.
22. As a DM, I want to be told when a cut would turn my Circle Area into an ordinary Shape, so that I don't lose its roundness by surprise.
23. As a DM, I want Turn into Shape in a Circle's Row menu, so that I can reshape it point by point or add a door.
24. As a DM, I want Undo to take back drawing, resizing, Turn into Shape and any other change to a Circle, so that mistakes cost nothing.
25. As a DM, I want to copy, cut and paste Circles like any other Shape, so that I can reuse them.
26. As a DM, I want to delete a Circle like any Shape, so that nothing about it is special to remove.
27. As a DM, I want Circles to fade when zoomed far out, as Shapes do, so that the Map stays readable.
28. As a DM, I want Find and Fit all to include Circles, so that I can get back to them.
29. As a DM, I want the shortcut help (?) to list the C key, so that I can discover it.
30. As a DM, I want Circles to survive Campaign export and import, so that my Maps travel intact.

## Implementation Decisions
- **Storage.** A Circle is an ordinary MapLine (closed, so a Shape) with an extra optional field
  `circle: { x, y, r }`: its centre and radius in squares. Its `points` hold a derived 64-point outline (the polygon
  used by hit tests, culling, bounds, cutting and Holes), always regenerated from `circle` and never edited directly.
  Its `segments` are all one kind (plain or wall). Old records and the export format need no migration: the field is
  optional and only new Circles have it.
- **One outline helper.** A pure function builds the outline from `{x, y, r}`. Every write that changes a Circle (draw,
  radius drag, move, scale, paste) sets `circle` and regenerates `points` through it, so the two never disagree. The
  existing point-mapping funnel (the move and scale paths for Lines) maps the centre and scales `r` for Circles, which
  keeps moveItems, scaleItems and the clipboard's repositioning unchanged.
- **Drawing.** A new `circle` Tool (key C, added to the Map keys and the help rows) with its own pointer drag in the
  panel, alongside DrawLayer. It uses the free pointer in world space (never snapped) and shows the preview and radius
  label through the existing screen-sized text. It records one undo step on release and follows the existing
  back-to-Select and Shift rules.
- **Rendering.** LinesLayer and AreasLayer draw a `<circle>` (anchor-relative, using the drawing units already used for
  far zoom) for a MapLine with `circle`, and a `<path>` for others. A Circle Area with Holes is drawn as a path made of
  two arcs plus its Hole rings with the even-odd fill rule, so it stays round. Wall styling applies to the whole stroke.
- **Editing.** For a lone selected Circle, a centre handle (moves the Circle; one undo step "Move Circle") and a radius handle replace ScaleHandles, using the same drag lifecycle (live,
  saved on release, Esc cancels, minimum size in screen pixels). Point handles are never shown for a Circle. The Line
  editor shows the radius (read-only text) and a plain/wall control in place of the per-segment controls. Clicking a
  segment on the canvas edits the whole outline.
- **Turn into Shape.** A Row menu action that drops `circle` and replaces `points` with a 32-point ring (segments all
  set to the Circle's kind). It is one undo step.
- **Cuts.** cutArea and normaliseArea keep working on the stored outline. A Hole result keeps `circle`. A Notch result
  drops `circle` (the outline becomes ordinary points), and the Notch confirm text adds that the Circle becomes a
  Shape. A Circle used as a cutter passes its outline like any Shape.
- **Undo, selection, clipboard.** These need no new step kinds. A Circle is a Line, so diffs, merges, selection items
  and clipboard copies carry the `circle` field along.

## Testing Decisions
- Good tests drive the app as the DM would and check what is on the Map, not internal state. Pure geometry gets unit
  tests.
- Unit: the outline helper (point count, every point at radius r, closed); moving and scaling a Circle through the
  existing helpers keep `circle` and `points` in agreement; Turn into Shape; cut results keep `circle` for a Hole and
  drop it for a Notch; keys (C claimed, help row listed).
- Whole-app (in-memory IndexedDB, like MapDraw.test.tsx and MapUndo.test.tsx): pick the Circle tool by button and by C;
  Make area / unmake on a Circle; the wall control; Turn into Shape from the Row menu, then undo; copy/paste a Circle;
  the Line editor shows the radius.
- Playwright (pointer drags, like e2e/map-scale-handles.spec.ts and map-selection-drag.spec.ts): drawing a Circle by
  drag (radius label, release selects it, Shift keeps the tool, Esc cancels, a tiny drag makes nothing); the radius
  handle grows and shrinks it and Esc cancels; a Circle in a box selection moves with the rest.

## Out of Scope
- Rectangles (dropped during grilling) and any other preset shapes.
- Ellipses or non-uniform Circle scaling.
- Doors or per-segment types on a Circle (Turn into Shape first).
- Snapping the centre or radius to the grid.
- A radius number field in the editor (the handle is the only way to resize).
- Turning an ordinary Shape back into a Circle.

## Further Notes
- Glossary: **Circle** added 2026-11-29.
- The 64-point outline is only for geometry (hit tests and cuts) and is never drawn. Turn into Shape uses 32 points so
  the DM gets a manageable number of handles.

- 2026-11-29 (after approval, user request): a selected Circle also has a centre handle to move it by its centre. Built in ticket 03.
