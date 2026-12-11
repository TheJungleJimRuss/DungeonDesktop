# 03: Saved Encounters, Map and Stat Block follow groups

**What to build:** Saving an encounter records which copies were split out (optional `solo` on the saved member) and loading restores it; old Saved Encounters load fully grouped. On the Map, every Token linked to a member of the active slot gets the active highlight. The Combatant Stat Block panel follows the active slot's lead member. Encounter difficulty and the XP award still count every member. See docs/specs/0019-monster-groups.md.

**Blocked by:** 02 Split and rejoin

**Status:** done

- [ ] Save then Load keeps a split-out copy split (whole-app test)
- [ ] All Tokens of the active group show as active on the Map
- [ ] Stat Block panel shows the group's monster on its turn
