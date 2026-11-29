# 04: Player card and Character sheets

**What to build:** The Player card tabs (Overview, Abilities, Skills, Gear, Spells, Story) become text tabs. HP Damage / Heal are text links everywhere, matching the tracker. ★ inspiration, − + quantities, Use / Restore spell slots and Gain / Spend coins become bare glyphs or text actions, with unchanged accessible names. The Character sheet roster gets a Row menu per member for its non-open actions; the member's name opens their sheet. Spec stories 20, 37, 47-48.

**Blocked by:** 01, 03 (shared HP controls)

**Status:** ready-for-agent

- [ ] Player card tabs are text tabs with aria-selected/pressed kept
- [ ] Sheet glyph controls are bare and muted until hover; accessible names are unchanged
- [ ] The roster's other actions are in a Row menu; the name opens the sheet
- [ ] Existing Party, Player card and character tests pass (menu-first where an action moved)
- [ ] Browser-checked in Day and Night, at desktop and phone width
