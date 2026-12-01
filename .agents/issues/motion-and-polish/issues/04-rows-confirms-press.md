# 04: Rows ease in, inline confirms fade, button press

**What to build:** New rows in the tracker, Party roster, NPC list and sheet sub-lists ease in (opacity + small rise, CSS only; no exits, removal stays instant). Inline confirms (Remove? Yes/No, End encounter) fade in where the button was. Buttons, `.primary`, `.text-action` and `.text-toggle` sink 1 px on `:active` (~80 ms). Map canvas items untouched. Spec 0018.

**Blocked by:** None (can start immediately)

**Status:** done (not committed)

- [x] Entrances use the motion tokens and are off under reduced motion
- [x] No layout shift in surrounding panels
- [x] Existing tests pass unchanged
- [x] Browser-checked Day and Night

**Built:** `useRowEntrance(keys, scope?)` in src/theme/motion.ts gives rows added after a list first showed `.row-enter`
for ROW_ENTER_MS (400 ms); rows present on opening (or after `scope` changes: Encounter id, character id) never get it.
Used by the tracker, roster (paused while the form replaces it), NPC list (keyed on all NPCs, so filters don't count)
and the sheet's attacks, equipment, pack contents and Items lists. CSS: `.row-enter` = overlay-in, `.confirm-inline`
= state-appear, press block at the end of styles.css (`transform` added to the control transition list).
Tests: src/RowEntrance.test.tsx, e2e/motion-rows.spec.ts (screenshots via SHOT_DIR).
