# 0014 Scale Lines and Areas

Status: draft 2026-11-28
Source: user request 2026-11-28 ("there should be a scale function for areas and lines on the map"). Interview answers:
corner handles + box, keep proportions, scale about the centre, no snapping.

## Problem Statement
A drawn Line, Shape, Route or Area can only be changed one point at a time, or moved whole. Making a forest Area a bit
bigger, or a room Shape a bit smaller, means dragging every point by hand and losing its proportions.

## Solution
In the Select tool, the selected Line (any kind: open Line, Shape, Route, Area) shows a dashed **scale box** around its
points with a handle at each of the four corners. Dragging a corner scales the whole thing **uniformly about the centre
of its box**: every point (an Area's Hole points too) moves away from or towards the centre by the same factor. The
factor is the pointer's distance from the centre divided by the distance where the press began, so the shape follows
the pointer smoothly. Nothing snaps to the grid. The change is shown live and saved on release.

- The box is padded a few screen pixels outside the points, so its corner handles never sit on a point handle (a
  rectangle's corners stay draggable as points).
- The box and handles are in screen pixels (constant size at every zoom), like point handles.
- A scale never shrinks the shape below 4 screen pixels on its larger side (it would become unreachable); the factor
  is clamped there.
- Esc during a scale drag cancels it (nothing saved). Otherwise Esc behaves as today.
- Scaling keeps everything else: segment kinds, route, area fields, Holes (scaled with the outline), label, lock.
  Uniform scaling about one centre can't make a Hole cross the outline, so no normalising or Notch confirm is needed.
- Not shown while Subtract shape or a "Cut notch?" waits (point handles still show while Subtract shape waits).
- Routes change length as they scale (their shown length follows).
- A single-point Line, or one whose points all coincide, shows no scale box.

## User Stories
1. As a DM, I want corner handles around a selected Area, so that I can make it bigger or smaller in one drag.
2. As a DM, I want the same for Lines, Shapes and Routes, so that every drawn thing resizes the same way.
3. As a DM, I want proportions kept, so that a round pond stays round.
4. As a DM, I want it to grow around its centre, so that it stays where I put it.
5. As a DM, I want Holes to scale with their Area, so that a donut stays a donut.
6. As a DM, I want the scale shown live and saved when I let go, so that I can judge it before committing.
7. As a DM, I want Esc to cancel a scale in progress, so that I can back out of a bad drag.

## Implementation Decisions
- Pure helper `scaleLine(l, centre, k)` in src/map/areas.ts (built on mapLinePoints) and `scaleFactor(centre, from, to,
  size, minSize)` with the clamp; unit-tested.
- MapPanel gets a `scaling` drag state `{ id, centre, k }` next to `moved`/`shift`; `live()` applies it, so layers,
  fading and labels need no change. Saved on release via patchLine with stored (world) points; the centre is computed
  in world space from boundsOf(points).
- A `ScaleHandles` component in src/map/ (like PointHandles) draws the box and four corner handles, aria-labelled
  "Scale <label> from <corner> corner", pointer-captured.

## Testing Decisions
- Unit: scaleLine (outline + Holes, other fields kept), scaleFactor (ratio, clamp, zero distance).
- App test (jsdom, same seam as other map tests): select an Area, drag a scale handle, the stored points grow about the
  centre; Holes scale; Esc mid-drag saves nothing; no box while Subtract shape waits.
- e2e (Playwright, real pointer): one drag of a corner handle on an Area at battle scale.
- Browser-check by hand at battle scale and zoomed out.

## Out of Scope
Rotation, free (non-uniform) stretch, snapping, scaling several things at once, a numeric scale field, scaling Markers
or Tokens.
