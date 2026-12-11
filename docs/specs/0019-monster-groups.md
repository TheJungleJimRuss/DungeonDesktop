# 0019 Monster groups

Status: approved 2026-12-11, built
Source: user request 2026-12-11 ("I need to make it so multiple of the same monsters share an initiative slot.").
Settled the same day: groups are automatic and the DM can split a copy out; one row with members inside; one
initiative roll per group; Saved Encounters keep splits. New domain term **Monster group** (GLOSSARY.md). No ADR.

## Problem Statement
Every copy of a monster gets its own row and its own initiative roll. Five Goblins are five turns spread through the
Initiative Order, so the DM steps through Goblin 1, then a Player, then Goblin 4, then Goblin 2… That's slow, it makes
the order long, and it isn't how most DMs run a pack of identical creatures. The 2024 rules suggest rolling once for a
group of identical monsters, so they all act on the same turn.

## Solution
Copies of the same monster form a **Monster group** automatically. A group takes one slot in the Initiative Order:
one row ("Goblin ×5") with one initiative number, and inside it a short list of its members. Each member keeps its
own HP, temp HP, conditions, concentration, death state and Token. When the group's turn comes, the whole group is
active at once, and Next turn moves past the group in one step.

The DM can split a member out of its group ("Own initiative" in its Row menu). It then gets its own row and slot in
the order, like a Combatant today, keeping its current initiative until the DM changes it. "Rejoin group" puts it
back and gives it the group's number. A group with only one member left shows as an ordinary row.

Saved Encounters remember which copies were split out.

## User Stories
1. As a DM, I want copies of the same monster to share one initiative slot, so that a pack of Goblins acts on one turn.
2. As a DM, I want this to happen automatically when I add a second copy, so that I don't have to set it up.
3. As a DM, I want the group shown as one row named "Goblin ×3", so that the Initiative Order stays short.
4. As a DM, I want to see each member (Goblin 1, Goblin 2, Goblin 3) inside the group's row, so that I can still tell them apart.
5. As a DM, I want each member to keep its own HP and HP bar, so that I can damage one Goblin without touching the others.
6. As a DM, I want each member's Damage, Heal, temp HP and max HP controls to work as they do today, so that nothing new needs learning.
7. As a DM, I want each member to keep its own conditions and concentration, so that one Goblin can be Prone while another isn't.
8. As a DM, I want each member to keep its own Token on the Map, so that I can move them separately.
9. As a DM, I want a single initiative box on the group's row, so that typing a number sets it for the whole group.
10. As a DM, I want "Roll monster initiative" to roll once per group, so that the group really shares one roll.
11. As a DM, I want ungrouped monsters (split-out copies and single monsters) to still roll their own initiative, so that nothing else changes.
12. As a DM, I want a copy I add mid-fight to join its group's existing initiative, so that I don't have to roll for it.
13. As a DM, I want a copy added to the group whose turn it is to be active straight away, so that it acts with the others.
14. As a DM, I want the whole group highlighted as the active turn, so that I know all of them act now.
15. As a DM, I want Next turn to move past the whole group in one press, so that stepping through the order is quick.
16. As a DM, I want Previous turn to step back over the group as one slot, so that undoing a turn works the same way.
17. As a DM, I want a group whose members are all defeated to be skipped, so that dead packs don't take turns.
18. As a DM, I want a group with some members defeated to still take its turn, with the defeated members greyed out inside it, so that I can see who's left.
19. As a DM, I want a member removed in "remove at 0 HP" mode to leave the group, so that the count updates ("Goblin ×2").
20. As a DM, I want timed conditions to count down for every member at the start or end of the group's turn, so that durations stay correct.
21. As a DM, I want legendary action uses to refill for every member at the group's turn, so that grouped legendary creatures still work.
22. As a DM, I want to split one member out of its group from its Row menu, so that a Goblin that gets its own moment can act separately.
23. As a DM, I want a split-out member to keep its current initiative until I change it, so that splitting doesn't move it unexpectedly.
24. As a DM, I want to roll or type a new initiative for a split-out member, so that it can act at a different time.
25. As a DM, I want to put a split-out member back with "Rejoin group", so that I can undo a split.
26. As a DM, I want a rejoined member to take the group's initiative, so that the group stays on one number.
27. As a DM, I want a group of one to look like an ordinary row, so that a lone Goblin doesn't show as "Goblin ×1".
28. As a DM, I want the tie-break Move up / Move down to move a group as one slot, so that I can order a tied group against a Player.
29. As a DM, I want to collapse and open a group's row like any other row, so that it doesn't take too much space when it's not its turn.
30. As a DM, I want "Show Stat Block" on the group's row, so that I can read the shared stat block once.
31. As a DM, I want the group's row Row menu to have "Remove group", so that I can clear a whole pack at once.
32. As a DM, I want each member's Row menu to keep Remove, temp HP, Roll HP and Show Stat Block, so that per-monster actions still work.
33. As a DM, I want custom monsters to group the same way as SRD monsters, so that my homebrew packs behave alike.
34. As a DM, I want different monsters (Goblin and Goblin Boss) never to share a group, so that their turns stay separate.
35. As a DM, I want Party members, ad-hoc entries and lair actions never to be grouped, so that only identical monsters share a turn.
36. As a DM, I want saving an encounter to remember which copies were split out, so that loading it gives the same order shape.
37. As a DM, I want Saved Encounters from before this change to load with every monster grouped, so that old saves just work.
38. As a DM, I want an in-progress Encounter from before this change to show its monsters grouped, so that I get the benefit right away.
39. As a DM, I want encounter difficulty and the XP award to count every member, so that grouping changes nothing in the maths.
40. As a DM using the keyboard, I want the group's initiative box and each member's controls to be reachable and labelled, so that the tracker stays accessible.

## Implementation Decisions
- **Grouping is derived, not stored as a list.** A Combatant of kind "monster" belongs to the group of its monster:
  the key is its monster id, or its base name (number stripped) when it has none. A new optional flag on Combatant,
  `solo`, marks a split-out member; absent means grouped. Party, ad-hoc and lair Combatants are never grouped. Old
  records have no flag, so they group automatically (stories 37-38) with no DB migration.
- **One number per group.** Every grouped member stores the group's initiative. The rules module keeps them equal:
  setting a grouped member's initiative sets every grouped member of that monster; adding a copy copies the group's
  current initiative (or leaves it unrolled if the group is unrolled); rejoining copies the group's number. If an old
  Encounter has grouped members with different numbers, the group uses the number of its first member in the order
  and the next write evens them out.
- **Slots.** The rules module gains a pure "slots" view of an Encounter: the Initiative Order as a list of slots, each
  a lone Combatant or a group with its members in number order. Sorting keeps a group's members together.
  `activeId` keeps pointing at one Combatant: for a group, its first member that isn't defeated (or its first member).
  "Is this Combatant's turn?" becomes "is it in the active slot?".
- **Turn rules work on slots.** Next / Previous turn step one slot; a slot is passed over when every member is
  defeated (unless everyone is). Turn start/end effects (condition countdown, legendary refill) run for every member
  of the slot. The tie-break moves a whole slot past a neighbouring slot with the same initiative.
- **Roll monster initiative** rolls once per group (1d20 + the monster's Dex modifier) and once per split-out or lone monster.
- **Split / rejoin** are two new rules functions (set / clear `solo`), offered in a member's Row menu as
  "Own initiative" and "Rejoin group" (the latter only on a split-out member whose group still exists).
- **Tracker UI.** A group renders as one `li` with the shared initiative input, the group name with "×N", the
  collapse toggle and its own Row menu (Show Stat Block, Move up/down, Remove group). Inside it, a list of member rows,
  each with the existing HP bar, HP controls, conditions and Row menu. The group's `li` carries aria-current when
  active. A group of one is a normal row. Removing the last-but-one member turns the group back into a normal row.
- **Map.** Tokens stay linked to individual Combatants; every Token of the active slot gets the active highlight.
- **Saved Encounters.** The saved member record gains optional `solo`; loading restores it. Positional link keys for
  Tokens are unchanged.
- **Stat Block panel** follows the active slot's lead member, as it follows the active Combatant today.

## Testing Decisions
- Good tests drive behaviour from the outside: pure rule tests feed an Encounter in and read the Encounter out; UI
  tests run the whole app on in-memory IndexedDB and act like the DM (add monsters, roll, press Next turn, read
  rows by role and label). No tests of component internals.
- **Rules seam (existing):** the Encounter rules tests cover grouping keys, shared initiative, add-a-copy-joins,
  slots, turn stepping over groups (incl. all-defeated skip and previous turn), per-member condition countdown and
  legendary refill, split/rejoin, tie-break moving a slot, and old records with no flag. Prior art: the existing
  rules, conditions and saved-encounter tests.
- **App seam (existing):** whole-app tests for the tracker: adding a second Goblin shows one "Goblin ×2" row with
  two members, one initiative box, Next turn skipping past the group, damaging one member, split and rejoin from the
  Row menu, and Save/Load keeping a split. Prior art: the Initiative tracker, Saved Encounters and Map Encounter
  tests. Existing tracker tests that find "Goblin 1" as its own row are updated to look inside the group.
- No new seam and no new e2e: nothing here needs a real pointer.

## Out of Scope
- Grouping different monsters together by hand (e.g. Goblins with their Goblin Boss).
- Group-wide damage or healing (one Fireball to several members at once).
- Grouping Party members or ad-hoc entries.
- Choosing a group's turn order inside the group; members simply list in number order.

## Further Notes
- "Initiative Order" in GLOSSARY.md now reads as a list of slots; a Monster group is one slot.
- XP and difficulty already count Combatants, not slots, so they're unchanged (story 39).
