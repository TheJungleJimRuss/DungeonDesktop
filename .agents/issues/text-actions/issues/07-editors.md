# 07: Editors (monster, character, Paste, Quick add)

**What to build:** The monster editor and Character form have Save as their one boxed button, with Cancel as text beside it. List additions become "+ Add trait", "+ Add skill", "+ Add attack" and similar links under each list. Each entry's × is a bare glyph, and reordering entries is in a per-entry Row menu (Move up / Move down / Remove). Helpers ("Reset to auto", "Paste stat block", "Write description", "Build attack", attack search) become text actions, and Delete is red text with its confirm. The Paste dialog keeps Fill as its one button, and Quick add follows the same rule. NPC and scene forms belong to tickets 05 and 06. Spec stories 38-42.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Each editor shows Save as its only boxed button; Cancel is text
- [ ] Add links read "+ Add …" under their lists; × glyphs keep names like "Remove Rapier"
- [ ] Monster editor entries reorder from a Row menu, with the first/last items' missing moves
- [ ] The unsaved-changes guard still works (text actions still mark the form dirty where they did)
- [ ] Existing editor, paste and character tests pass
- [ ] Browser-checked in Day and Night
