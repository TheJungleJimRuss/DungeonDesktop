# 02: Split and rejoin

**What to build:** A member's Row menu has "Own initiative": it sets an optional `solo` flag on the Combatant, which then has its own row and slot, keeps its current initiative and rolls separately in "Roll monster initiative". A split-out member's Row menu has "Rejoin group" (only while its group still exists): clears the flag and takes the group's number. The group's own Row menu has Show Stat Block, Move up / Move down (tie-break moves the whole slot past a neighbouring slot with the same initiative) and "Remove group" (removes every grouped member). Removing members down to one turns the group back into an ordinary row; "remove at 0 HP" mode drops a member from its group. See docs/specs/0019-monster-groups.md.

**Blocked by:** 01 Groups share a slot

**Status:** done

- [ ] Split and rejoin rules functions, tie-break by slot (rules tests)
- [ ] Own initiative from the Row menu makes a separate row; Rejoin group puts it back with the group's number (whole-app test)
- [ ] Remove group removes all grouped members, leaving split-out ones
- [ ] Move up / down moves a tied group as one slot
