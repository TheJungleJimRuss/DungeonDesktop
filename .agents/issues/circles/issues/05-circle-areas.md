# 05: Circle Areas

**What to build:** A Circle can be Made area and unmade, and its Area fill stays round. A cut fully inside makes a Hole and keeps `circle` (drawn as a path of two arcs plus the Hole rings, even-odd fill). A cut across the edge (Notch) drops `circle` and the Notch confirm says the Circle becomes a Shape. A Circle used as a cutter on another Area cuts with its outline. See spec 0017.

**Blocked by:** 01, 04

**Status:** done (not committed)

- [x] Unit tests: cut results keep `circle` for a Hole and drop it for a Notch
- [x] Whole-app: Make area / unmake a Circle; Notch confirm text mentions it becomes a Shape
- [x] A Circle Area with a Hole renders round (arc path), not as a polygon
- [x] A Circle cuts a round Hole out of another Area

**Notes (2026-11-29):** Cuts are saved through `applyAreaCut` (src/map/circle.ts): Holes keep `circle`, a new outline drops it. Fixed in cut.ts:
cutArea/normaliseArea compared the clipped (6-decimal rounded) outer ring with the unrounded stored outline, so any cut inside a Circle
(irrational points) read as a Notch; they now compare with the outline rounded the same way.
