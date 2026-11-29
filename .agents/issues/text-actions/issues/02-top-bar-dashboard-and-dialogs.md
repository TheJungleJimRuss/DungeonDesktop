# 02: Top bar, Dashboard and dialogs

**What to build:** The top bar reads as a running head. Mode tabs become text tabs (current Mode in rubric on a gold underline). All campaigns, Search, + Add, Dashboard and Stat Blocks become small-caps text actions, and ? and the Theme switch become bare glyphs. On the Dashboard, "Continue in <Mode>" stays the one button, and Customize Dashboard, Done and a panel's Remove become text actions. Dialogs keep at most one boxed button: Cancel and similar exits become text, and a destructive final confirm (Delete campaign) is a red button. This covers Global Search filter chips (text toggles), shortcut help, the Award XP step, the old-maps notice and the update prompt. Spec stories 19, 24, 27-29, 43-46, 50.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Mode tabs are text tabs; their names and shortcuts are unchanged
- [ ] Top bar items are text actions; ? and Theme are glyphs with their current accessible names
- [ ] "Continue in <Mode>" is the Dashboard's only boxed button; customizing uses text actions
- [ ] Every dialog has at most one boxed button; destructive confirms are red buttons; Cancel is text
- [ ] Global Search filter chips are text toggles
- [ ] Existing tests pass with unchanged selectors
- [ ] Browser-checked in Day and Night, at desktop and phone width
