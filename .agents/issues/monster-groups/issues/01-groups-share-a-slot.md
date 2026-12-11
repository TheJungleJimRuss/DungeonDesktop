# 01: Groups share a slot

**What to build:** Copies of the same monster (same monster id, or same base name when there is none; kind "monster" only) form a Monster group that takes one slot in the Initiative Order. The tracker shows the group as one row "Goblin ×N" with one initiative box and the collapse toggle, and inside it each member (Goblin 1, Goblin 2…) with its own HP bar, HP controls, conditions and Row menu as today. Typing the group's initiative sets every member; "Roll monster initiative" rolls once per group; a copy added later joins the group's number (unrolled if the group is). The whole group is active together (aria-current on the group's row); Next / Previous turn step one slot; a slot is skipped only when every member is defeated (unless everyone is). Turn start/end effects (timed condition countdown, legendary refill) run for every member. A group of one is an ordinary row. Old Encounters (no `solo` flag) group automatically; grouped members with unequal numbers use the first member's number. See docs/specs/0019-monster-groups.md.

**Blocked by:** None (can start immediately)

**Status:** done

- [ ] Pure rules: a slots view of an Encounter; sort keeps group members together; shared initiative on set and on add; turn stepping by slot; per-member countdown and legendary refill; old-record grouping (rules tests)
- [ ] Tracker shows "Goblin ×2" with two member rows and one initiative box (whole-app test)
- [ ] Roll monster initiative gives every member of a group the same number
- [ ] Next turn passes the whole group in one press; an all-defeated group is skipped
- [ ] Damaging one member leaves the others unchanged
- [ ] Party, ad-hoc and lair Combatants and different monsters never group
