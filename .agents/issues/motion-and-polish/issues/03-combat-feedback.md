# 03: Combat feedback: HP bar ease, damage/heal flash, turn scroll

**What to build:** HP bars ease to their new width (~250 ms). A hook compares a combatant's or Party member's HP with its previous rendered value (keyed by id): a drop gives a damage flash state, a rise a heal flash state, for ~600 ms, as a class and data attribute on the row/card (red/green tint). Never on first render; immune damage (no change) does not flash; changes from any source (tracker, Player card, Map Token, another tab) flash. Used on tracker rows, the Player card and Party roster cards. State badges just fade in. When the active combatant changes, the tracker scrolls its row into view (block "nearest", smooth unless reduced motion), only if not fully visible. Spec 0018.

**Blocked by:** None (can start immediately)

**Status:** done (not committed)

- [x] Whole-app tests: damage flashes the row, heal flashes heal, no flash on load, no flash for immune damage, Player card flashes when HP changes from the tracker
- [x] Whole-app test: Next turn calls scrollIntoView on the new active row (stubbed)
- [x] Turn glow keeps its 200 ms fade
- [x] Browser-checked Day and Night
