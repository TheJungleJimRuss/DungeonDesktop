# 0015 Text actions and Row menus (fewer buttons)

Status: done 2026-11-28 (approved 2026-11-28)
Labels: ready-for-agent
Source: user request 2026-11-28 ("Less things to be buttons and just be text you can click on"), after the Campaign
picker was rebuilt as a contents page (Campaign name opens it, other actions in a ⋯ menu, Create/Import as text).
The DM chose to apply that style to the whole app and settled the rules in a design interview the same day.

## Problem Statement
The app has about 330 buttons, and almost all of them are drawn as raised, bordered keycaps. The Gilded Codex / Night
Grimoire Themes (spec 0013) make the app read as a book, but the button boxes make it read as a control panel again,
and they're densest where the DM looks most often. Each combatant in the Initiative tracker carries about 20 boxed
controls. Scene rows, pinned notes, saved Encounters and editor lists repeat Up / Down / Edit / Delete boxes on every
row. Because every action looks equally loud, nothing tells the DM which action matters on a screen. The DM wants
most actions to be words they can click, the way the new Campaign picker works.

## Solution
Each panel or form shows at most one real button: its **Main action** in its current state. Examples are Save while
editing, Start encounter before a fight, Next turn during it, and Roll. Every other action becomes a **text action**.
That is a clickable word in muted ink with a faint underline, which turns rubric red on hover. A text action has at
least a 24px click area, with no box.

Every list works like the Campaign picker. The item's name opens or selects it, and the item's other actions sit in
its **Row menu**: a ⋯ that is always visible in faint ink. Move up / Move down live in the Row menu, so ↑ ↓ boxes
leave the rows.

Toggles and tabs become words, with the current one in rubric on a gold underline. This covers Mode tabs, Player card
tabs, Map tools, dice, Advantage/Disadvantage and segment types. Danger actions become red text, and their existing
confirmations stay; the final confirm is a real red button. Glyph controls (× ★ − + ? ☀/☾) lose their boxes and stay
muted until hovered. The top bar reads like a book's running head: all text, no boxes.

## User Stories
### The rule
1. As a DM, I want each panel to show at most one boxed button, so that I can see at a glance what the panel is for.
2. As a DM, I want the one button to change with the panel's state (Start encounter before a fight, Next turn during it), so that the button is always the thing I'll press next.
3. As a DM, I want every other action to be a clickable word, so that screens read like a book page rather than a control panel.
4. As a DM, I want clickable words in a calm muted ink that turns rubric red on hover, so that pages stay quiet and red stays meaningful.
5. As a DM, I want names that open something (a Campaign, NPC, Location, Scene, Combatant) to stay in the title colour, so that what I open stands apart from what I do.
6. As a DM, I want every clickable word to have a click area at least 24px tall, so that I can hit it as easily as a button.
7. As a DM using only the keyboard, I want every text action to be focusable with a visible focus ring, so that losing the boxes doesn't lose keyboard access.
8. As a DM using a screen reader, I want text actions to stay real buttons with the same names they have today, so that nothing changes for assistive technology.
9. As a DM, I want the same look for text actions in Day and Night, readable on both, so that the rule holds in either Theme.

### Row menus
10. As a DM, I want every list item's name to open or select it, so that the most common action needs no extra target.
11. As a DM, I want each list item's other actions (Rename, Duplicate, Edit, Move up, Move down, Remove, Export…) in a ⋯ Row menu, so that rows stay uncluttered.
12. As a DM, I want the ⋯ always visible in faint ink, so that I can find it on a touch screen or with the keyboard.
13. As a DM, I want the Row menu to open with a click or Enter, move with the arrow keys and close with Esc or a click elsewhere, returning focus to the ⋯, so that it behaves like a proper menu.
14. As a DM, I want keyboard shortcuts paused while a Row menu is open, so that pressing a key in the menu doesn't switch Mode.
15. As a DM, I want Move up / Move down in the Row menu wherever I can reorder (Combatants, Scenes, pinned notes, monster editor entries), so that reordering is still possible without ↑ ↓ on every row.
16. As a DM, I want Row menu items that don't apply (Move up on the first item) to be left out or disabled, so that the menu never offers a no-op.
17. As a DM, I want Delete / Remove in a Row menu shown in red text, so that it stands apart from safe actions.
18. As a DM, I want Row menus in NPC lists, Locations, Scenes, Sessions, pinned notes, scratch notes, saved Encounters, custom entries, the Party roster, Combatants and Map Tokens, so that every list works the same way.

### Toggles and tabs
19. As a DM, I want the Mode tabs as words with the current Mode in rubric on a gold underline, so that the top bar looks like a running head.
20. As a DM, I want the Player card tabs (Overview, Abilities, Skills, Gear, Spells, Story) as text tabs, so that they match the Mode tabs.
21. As a DM, I want the Map tools (Select, Draw, Marker, Ruler) as text tabs with the current tool underlined, so that the Map toolbar fits the page.
22. As a DM, I want Fit all and zoom as text actions, so that the Map toolbar has no boxes.
23. As a DM, I want the dice (d4 to d100) as a row of clickable words with the chosen die underlined, and Roll as the one button, so that the Dice Roller reads cleanly.
24. As a DM, I want Advantage / Disadvantage, segment types, the Global Search filter chips and the other pressed/unpressed choices as text toggles, so that every toggle looks alike.
25. As a DM, I want a text toggle's pressed state shown by colour and underline, never by colour alone, so that the state is still clear without colour vision.

### Danger
26. As a DM, I want delete / end / remove actions as red text, so that they look serious without being boxed.
27. As a DM, I want today's confirmations kept (the Delete campaign dialog, "Yes, end it", inline delete confirms), so that removing the boxes doesn't make deleting easier.
28. As a DM, I want the final confirm of a destructive action to be a real red button, so that the irreversible step is unmistakable.
29. As a DM, I want "Cancel" / "Keep fighting" in a confirm to be text, so that the safe way out is calm and the danger is the only box.

### Combat
30. As a DM mid-fight, I want Next turn to be the tracker's one button, so that the thing I press every turn is the easiest to hit.
31. As a DM, I want Previous turn, Roll monster initiative and Add as text actions, so that they don't compete with Next turn.
32. As a DM, I want each open Combatant to keep its HP field with Damage · Heal as text links beside it, and Enter still applying damage, so that HP changes stay one step.
33. As a DM, I want −5 / +5 as bare glyph actions, so that quick nudges stay on the row without boxes.
34. As a DM, I want death saves, concentration, legendary and lair uses, and conditions shown as text actions on the open row, so that what changes mid-fight stays visible.
35. As a DM, I want Temp HP, Roll HP, Move up / Move down, Show Stat Block and Remove in the Combatant's Row menu, so that rarely used actions don't crowd the row.
36. As a DM, I want End encounter as red text with its two-step confirm, so that ending a fight stays deliberate.
37. As a DM, I want the Player card and Character sheet roster's Damage / Heal as text links, so that HP looks the same everywhere.

### Editors and forms
38. As a DM, I want Save to be a form's one button and Cancel a text action beside it, so that saving is obvious.
39. As a DM, I want list additions in editors written as "+ Add trait", "+ Add skill", "+ Add attack", "+ Add secret", "+ Add scene", "+ Add note" under the list they add to, so that adding reads like part of the list.
40. As a DM, I want × on chips and list items as a bare glyph, muted until hover, so that removable things don't each carry a box.
41. As a DM, I want "Reset to auto", "Paste stat block", "Write description", "Build attack" and similar helpers as text actions, so that only Save is boxed.
42. As a DM, I want an editor's Delete as red text with its confirm, so that it matches every other danger action.

### Top bar and Dashboard
43. As a DM, I want the top bar's All campaigns, Search, + Add, Dashboard and Stat Blocks as small-caps text actions, so that the bar reads like a running head.
44. As a DM, I want ? and the Theme switch as bare glyphs, so that the bar's edges stay quiet.
45. As a DM, I want "Continue in <Mode>" to stay the Dashboard's one button, so that resuming play is the obvious action.
46. As a DM, I want Customize Dashboard, Done and a panel's Remove as text actions, so that customizing doesn't add boxes.

### Glyphs and small controls
47. As a DM, I want ★ (inspiration, starred Locations), − + quantities, Use / Restore spell slots and Gain / Spend coins as bare glyphs or text actions, so that sheets stay readable.
48. As a DM, I want glyph actions to keep their current accessible names ("Remove Rapier", "Star Old Mill"), so that they stay clear to screen readers.

### Consistency
49. As a DM, I want the Campaign picker to follow the same ink colour for text actions as everywhere else, so that it isn't the odd one out.
50. As a DM, I want dialogs to keep at most one boxed button too (plus a red confirm where they delete), so that the rule holds inside dialogs.
51. As a DM on a phone or tablet, I want text actions and the ⋯ to keep their 24px click areas and wrap cleanly, so that the app still works on small screens.

## Implementation Decisions
- **Vocabulary:** Main action, text action and Row menu (GLOSSARY.md: Main action, Row menu). A text action is still a native `button` element; only its look changes. No anchors stand in for actions.
- **One shared text-action style:** a single class for text actions, replacing the scattered `.link`, `.name-toggle`, `.skill-toggle`, `.pack-toggle`, `.roster-pick` and `roll-link` resets. It has no background, border or shadow, muted ink, a faint underline, rubric on hover, the focus ring, and padding giving at least a 24px click area. Variants: muted (default), title (names that open things), danger (red), and glyph (no underline, for × ★ − + ? ☀/☾ ⋯). The unused `ghost` class goes.
- **One shared text-toggle style** for every pressed/current choice (aria-pressed or aria-current): the current one in rubric with a 2px gold underline, the others in muted ink. Underline plus colour, never colour alone.
- **Buttons stay buttons:** the boxed button style remains for the Main action (primary), the red final confirm (danger), and dialog/menu internals that need it. A panel shows at most one primary at a time, chosen by state.
- **Shared Row menu component:** the picker's local ⋯ menu moves into a shared UI module. Its interface: an accessible label ("Actions for <name>") and a list of items, each with a label, an optional danger flag, an optional disabled flag and an action. It renders the trigger with aria-haspopup="menu" / aria-expanded and a `role="menu"` list of `role="menuitem"` buttons. Focus goes to the first item on open; Up/Down/Home/End move; Esc closes and returns focus to the trigger; a click outside closes it. Export stays a menu item through the same interface (the item's action does the download).
- **Shortcuts pause while a Row menu is open:** the shortcut listener treats an open `role="menu"` like an open dialog. Panel claims (Map Esc/Delete) don't fire while a menu has focus.
- **Combatant row:** the open row keeps the HP field, Damage · Heal text actions, −5/+5 glyphs, death saves, concentration, legendary/lair uses and conditions as text actions. Temp HP, Roll HP, Move up/down, Show Stat Block and Remove move into the Combatant's Row menu. The collapsed row is unchanged (name, initiative, HP bar, state).
- **Reordering** everywhere is Move up / Move down in the Row menu. The first item has no Move up and the last no Move down. Focus returns to the moved item's ⋯.
- **Confirmations keep their current flow** (dialog, inline "Yes, end it", inline delete confirms). Only their look changes: the final destructive control is a red boxed button, and Cancel / Keep fighting are text.
- **Top bar:** Mode tabs as text tabs, the other items as small-caps text actions, ? and Theme as glyphs. Shortcut labels and keys don't change.
- **Map:** the tool buttons become text tabs (aria-pressed kept). Fit all and zoom become text/glyph actions. Line, Area and Marker editors follow the editor rules. Each Token gets a Row menu instead of its Delete box.
- **Accessible names don't change**, except where an action moves into a Row menu: there it's found as a menuitem after opening "Actions for <name>". Visible text moving under a menu is the only user-facing change in naming.
- **Picker:** "Create campaign", "Import campaign" and "Update campaigns from files" take the shared muted text-action colour (today they're link blue).
- **Delivery:** shared pieces first (text-action and text-toggle styles, shared Row menu, shortcuts pause), then by area: top bar and Dashboard; combat (tracker, HP controls, Player card, roster); lists (NPCs, Locations, Scenes, Sessions, notes, saved Encounters, custom entries); editors (monster, character, NPC, scene forms); Map. Each area lands green on its own.

## Testing Decisions
- **One seam, as today:** the whole app on in-memory IndexedDB, driven like a user (Testing Library). Tests find actions by role and name: `button` for text actions (unchanged names), and `menuitem` after opening "Actions for <name>" for Row menu actions. Playwright only where jsdom can't reach (unchanged e2e specs keep passing; their selectors change only where an action moved into a Row menu).
- **A good test** checks what the DM can do and see: that the action is reachable, does the same thing as before, and that the Row menu opens, moves with arrows, closes on Esc and returns focus. Never test class names or CSS.
- **New tests:**
  - the shared Row menu (open, arrows, Home/End, Esc, outside click, disabled and danger items);
  - shortcuts paused while a menu is open (pressing 1 in a menu doesn't change Mode);
  - Move up / Move down from a Row menu in one list (Scenes) and on Combatants, with the first and last items' missing moves;
  - the Main action rule on the Initiative tracker (Start encounter before, Next turn during, each the only primary).
- **Existing tests:** update every test that clicks a moved action to open the Row menu first, as was done for the Campaign picker (App.test, portability.test). Prior art for the picker menu is App.test's "opens a Campaign by clicking its name, and keeps the other actions in a menu".
- **Contrast:** the muted ink and rubric hover pairs on panel, page and raised surfaces are added to the existing palette contrast test (at least 4.5:1 for text actions, 3:1 for glyphs).
- **By eye:** each area is checked in the browser in Day and Night, at desktop width and at phone width.

## Out of Scope
- Changing what any action does, or its keyboard shortcut.
- New actions, drag-to-reorder, and right-click context menus.
- Changing the colours, fonts or frames from spec 0013 (beyond the text-action ink and the toggle underline).
- The Map canvas itself (Lines, Areas, Markers, Tokens as drawn); only the toolbar and editors change.
- Dialog layouts beyond button styling.

## Further Notes
- The Campaign picker (built 2026-11-28 ahead of this spec) is the reference: names open, ⋯ Row menu, text actions. It moves onto the shared Row menu and text-action style in the first ticket.
- WCAG 2.2 target size (2.5.8, minimum 24×24 CSS px) is the reason for the 24px click area.
- Known risk: about 120 secondary actions move or restyle, so many tests change selectors. The per-area slicing keeps each change reviewable.
