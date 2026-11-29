# 01: Shared text actions, text toggles and Row menu (Campaign picker first)

**What to build:** The shared pieces every later ticket uses, proven on the Campaign picker. A text action looks like a clickable word: muted ink, a faint underline, rubric on hover, a visible focus ring and a click area at least 24px tall. It has four variants: muted, title (names that open things), danger (red) and glyph (no underline). A text toggle shows the current or pressed choice in rubric with a gold underline. The shared Row menu is a ⋯ that is always visible in faint ink, labelled "Actions for <name>", with items that can be danger or disabled. Keyboard shortcuts pause while a Row menu is open. The Campaign picker's local menu moves onto the shared Row menu, and Create / Import / Update take the shared muted ink instead of link blue. Spec: docs/specs/0015-text-actions-and-row-menus.md (stories 1-14, 16-17, 25, 49).

**Blocked by:** None (can start immediately)

**Status:** done 2026-11-28

- [x] One shared text-action style with muted, title, danger and glyph variants; a 24px minimum click area; a visible focus ring; the same look in Day and Night
- [x] One shared text-toggle style (aria-pressed / aria-current): the current choice in rubric with a 2px gold underline, never colour alone
- [x] A shared Row menu: opens with a click or Enter and focuses the first item; Up/Down/Home/End move; Esc closes and refocuses the ⋯; a click outside closes it; danger items are red; disabled items are skipped or disabled
- [x] The shortcut listener treats an open role="menu" like an open dialog (pressing 1 in a menu doesn't change Mode), and panel claims don't fire while a menu has focus
- [x] The Campaign picker uses the shared Row menu and text actions, and its existing tests still pass
- [x] The palette contrast test covers the text-action ink and rubric hover on page, panel and raised surfaces (4.5:1 for text, 3:1 for glyphs)
- [x] New tests: the Row menu's keyboard and mouse behaviour, and shortcuts pausing while a menu is open
- [x] Browser-checked in Day and Night
