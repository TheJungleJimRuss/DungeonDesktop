# 03: Initiative tracker and Combatant row

**What to build:** The tracker shows one Main action by state: Start encounter before a fight, Next turn during it. Previous turn, Roll monster initiative, Add and Save encounter become text actions. End encounter is red text and keeps its two-step confirm ("Yes, end it" is the red button, "Keep fighting" is text). Each open Combatant keeps the HP field with Damage · Heal as text links beside it (Enter still applies damage), −5/+5 as glyphs, and death saves, concentration, legendary and lair uses and conditions as text actions. Temp HP, Roll HP, Move up / Move down, Show Stat Block and Remove move into the Combatant's Row menu ("Actions for <name>"). The first Combatant has no Move up and the last no Move down, and focus returns to the moved Combatant's ⋯. The collapsed row is unchanged. Spec stories 2, 15, 30-36.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Start encounter / Next turn is the tracker's only boxed button in each state (tested)
- [ ] The shared HP controls show Damage · Heal as text links; the damage-type select and Enter behaviour are unchanged
- [ ] The Combatant Row menu holds Temp HP, Roll HP, Move up, Move down, Show Stat Block and Remove (Remove in red)
- [ ] Reordering from the Row menu works, with the first/last items' missing moves (tested)
- [ ] End encounter's confirm keeps its flow, including the keep-tokens checkbox and the Award XP step
- [ ] Every existing combat test passes, opening the Row menu first where an action moved
- [ ] Browser-checked mid-fight in Day and Night
