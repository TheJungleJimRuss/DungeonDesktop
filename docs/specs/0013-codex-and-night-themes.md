# 0013 Codex and Night Themes (UI style overhaul)

Status: done 2026-11-28 (approved 2026-11-28; tickets 01-09 built)
Labels: ready-for-agent
Source: user request 2026-11-28 ("a full stylistic UI overhaul, very stylized"). Two rounds of style mocks
(docs/style-options/style-options.html, style-options-2.html); the DM picked Gilded Codex as the day look and
Night Grimoire as the night look, then settled the details in a design interview the same day.

## Problem Statement
DungeonDesktop looks like a generic dark web tool: navy panels, system font, violet accents. Nothing about it says
"tabletop fantasy", and there is only one look, which is too dark for a bright room and was never designed for one.
The Map's default colours (flat web blue, orange, grey) clash with any styled frame around them. The DM wants the app
to feel like a campaign book at the table while staying as dense and readable as it is today.

## Solution
The app gets two **Themes** that form one design system:

- **Day** (Gilded Codex): vellum page, ink-brown text, rubric red titles, gold frames, jade accents.
- **Night** (Night Grimoire): oxblood leather, parchment text, gold tooling, ember glow.

Both share the same type, layout, spacing and meaning; only colours change. A sun/moon button at the right of the top
bar cycles Day → Night → System (System follows the computer's light/dark setting, and is the default). The choice is
kept per device.

> Changed 2026-11-28 (user request): the Theme button toggles Day ↔ Night only; there is no System option. With nothing chosen yet on a device, the app follows the computer's light/dark setting (and keeps following it until the first click). `nextThemeChoice` became `otherTheme(theme)`.

Across the whole app:

- **Type:** blackletter (Grenze Gotisch) for titles only: campaign name, Mode and panel titles, Stat Block and NPC
  names, dialog titles. Everything else is Alegreya, a sturdy old-style serif, at 14px (up from 13px), with small caps
  for buttons and Mode tabs and tabular numbers where digits line up. Fonts ship with the app so it works offline.
- **Frames ornate, content dense:** panels get a straight gold double rule with ❦ fleurons on the corners; dialogs and
  the Stat Block header get an arched top. Forms, lists and tables inside panels stay compact and plain.
- **Meaning in colour:** jade means the party, rubric red means monsters, in both Themes (HP bars, Tokens, turn
  markers). Blue stays free for conditions and links.
- **Active turn:** a still ember glow on the current combatant's row and Token ring; when the turn passes it fades to
  the next over about 200 ms (no fade with reduced motion).
- **Icons:** today's glyphs (★ ☆ ▸ ▾ ✓ ✗ ↑ ↓ ×) stay, tinted in Theme colours.
- **The Map is themed:** parchment in both Themes (by night a slightly dimmed vellum, about #e4d5b0, decided 2026-11-28 to replace the dark leather Map), gold or ink walls, rubric doors, themed grid, labels
  and selection.
- **Ink palette:** new Areas, Markers and Tokens default to, and offer as swatches, about eight ink colours that read on
  both Themes. The free colour picker stays. Existing items keep the colours they have.
- **Campaign picker as a book cover:** the app name set large in blackletter, Campaigns shown as bound volumes.
- **Contrast:** every text colour meets WCAG AA (4.5:1 body, 3:1 large titles, borders and focus rings) on its
  background in both Themes; mock shades are adjusted where they fail. Decorative hairlines (the faint `line`
  role and the Map grid) are exempt (decided 2026-11-28); the strong border (`line-strong`) carries the 3:1 rule.

It lands as **tokens first, then ornament**: the first slice swaps every colour and font and adds the Theme button,
so the whole app is in the new Themes at once; later slices add frames, the Map, the Stat Block, the picker cover and
polish. The app never shows half old, half new.

## User Stories
1. As a DM, I want the app to look like a campaign book, so that it sets the mood at the table.
2. As a DM playing in daylight, I want a light Day Theme, so that the screen isn't a dark slab in a bright room.
3. As a DM playing at night, I want a dark Night Theme, so that the screen doesn't glare in a dim room.
4. As a DM, I want the app to follow my computer's light/dark setting by default, so that it is right without setup.
5. As a DM, I want a sun/moon button in the top bar that cycles Day, Night and System, so that I can switch mid-session in one click.
6. As a DM, I want the button's tooltip and accessible name to say the current choice, so that I know what the next click does.
7. As a DM, I want my Theme choice remembered on this device, so that it survives a reload.
8. As a DM with the app open in two tabs, I want a Theme change in one to show in the other, so that they never disagree.
9. As a DM using two devices, I want each device to keep its own Theme, so that my laptop at the table and desktop at home can differ.
10. As a DM on System, I want the app to switch when my computer switches light/dark, so that it follows sunset automatically.
11. As a DM, I want the page not to flash the wrong Theme on load, so that opening the app at night doesn't blind me.
12. As a DM, I want both Themes to share type and layout, so that switching doesn't move anything on screen.
13. As a DM, I want titles in blackletter and everything else in a readable serif, so that the app looks bookish without being slow to read.
14. As a DM, I want body text at 14px, so that stat blocks and notes are comfortable over a four-hour session.
15. As a DM, I want buttons and Mode tabs in small caps, so that controls read as controls and fit the book look.
16. As a DM, I want numbers (HP, initiative, AC, ability scores) in tabular figures, so that columns line up.
17. As a DM, I want panels framed with a gold double rule and corner fleurons, so that the Dashboard and Modes look like illuminated pages.
18. As a DM, I want forms, lists and tables inside panels to stay compact, so that the restyle doesn't cost me room.
19. As a DM, I want dialogs (Global Search, confirmations, Award XP, Paste stat block, shortcut help) styled with an arched top, so that they feel like part of the book.
20. As a DM, I want the Stat Block to read like a bestiary page (blackletter name with a coloured initial, rubric rules, ability row), so that monsters feel like they come from a tome.
21. As a DM, I want party HP bars, Tokens and markers in jade and monsters' in rubric red in both Themes, so that I can tell sides apart without reading names.
22. As a DM, I want the current combatant's row to glow like embers, so that I see whose turn it is from across the table.
23. As a DM, I want the current combatant's Token on the Map to carry the same glow ring, so that the tracker and the Map agree.
24. As a DM, I want the glow to fade briefly to the next combatant when I press Next turn, so that I see the turn move.
25. As a DM with reduced motion on, I want the glow to move instantly, so that nothing animates for me.
26. As a DM, I want Dying, Defeated, Bloodied and condition states to stay clearly distinct in both Themes, so that no state hides in the palette.
27. As a DM, I want the Map drawn on parchment in both Themes (dimmed a little by night), so that it looks like part of the same book and stays easy to read.
28. As a DM, I want walls, doors, Routes, the grid, labels, the ruler, the speed ring and selection handles in Theme colours, so that the whole Map matches.
29. As a DM, I want Area, Marker and Route labels readable on both Theme backgrounds, so that switching Theme never hides a name.
30. As a DM, I want existing Areas, Markers and Tokens to keep the colours I gave them, so that my Maps don't change under me.
31. As a DM, I want new Areas, Markers and Tokens to default to an Ink palette colour, so that new drawings fit the Theme.
32. As a DM, I want Ink palette swatches in the Area, Marker and Token editors, so that I can pick a fitting colour in one click.
33. As a DM, I want the free colour picker kept beside the swatches, so that I can still use any colour.
34. As a DM, I want Tokens added from an Encounter to be jade for party members and rubric red for monsters, so that sides match the tracker.
35. As a DM, I want the Party Token in an Ink palette colour that stands out on both Themes, so that I find the party at any zoom.
36. As a DM, I want the Campaign picker to look like a book cover with Campaigns as bound volumes, so that opening the app feels like opening my campaign.
37. As a DM, I want the top bar to carry the Campaign name in blackletter and the Mode tabs in small caps, so that I always know where I am.
38. As a DM, I want keyboard focus clearly visible in both Themes, so that I can drive the app from the keyboard.
39. As a DM, I want every text colour to meet WCAG AA contrast in both Themes, so that gold on parchment or red on leather never becomes unreadable.
40. As a DM, I want the app to keep working offline with the new fonts, so that a dead table Wi-Fi changes nothing.
41. As a DM, I want Location type dots, the dice roller, character sheets, notes and the Dashboard customiser restyled too, so that no screen is left in the old look.
42. As a DM, I want the SRD attribution footer kept and readable in both Themes, so that the licence notice stays visible.

## Implementation Decisions
- **Theme state (new deep module).** A small module owns the Theme choice: `"day" | "night" | "system"`, read and
  written per device in localStorage under the existing `dungeon-desktop:` prefix with the usual try/catch, and
  broadcast through the change bus so other tabs follow. It resolves the effective Theme (`"day" | "night"`) from the
  choice and the OS `prefers-color-scheme`, listens to OS changes while on System, and sets `data-theme` on the root
  element. Interface: `getThemeChoice()`, `setThemeChoice(choice)`, `nextThemeChoice(choice)` (Day → Night → System),
  `resolveTheme(choice, osPrefersDark)`, and a `useTheme()` hook returning `{choice, theme, cycle}`.
- **No flash on load.** The Theme is applied before the first React render (in the app's entry, from localStorage and
  matchMedia), so the first paint is already in the right Theme.
- **Theme colour table (one source).** Both Themes' colours live in one TypeScript table of named roles (page, panel,
  panel-raised, text, text-muted, title, rubric, gold, jade, ember, danger, warning, line, line-strong, focus, map-bg,
  map-grid, map-wall, map-door, map-label, party, monster, and so on). The app writes the effective Theme's roles into
  CSS custom properties on the root. The same table declares which text role sits on which background role (and at
  which size class) for the contrast test.
- **Stylesheet.** The four layered `:root` token blocks collapse into one token set fed by the table. All ~59 colour
  literals outside the tokens and the dark-only `color-mix` toward white/transparent and `rgba(0,0,0,…)` shadows move
  onto Theme roles. `color-scheme` follows the effective Theme. Class names stay exactly as they are (tests and e2e
  select on them).
- **Fonts.** Grenze Gotisch (titles) and Alegreya (text, with italic, bold and small caps) are bundled with the app
  (self-hosted, not a third-party CDN) so the build's service worker precaches them; both are SIL OFL. Body size
  becomes 14px; `kbd` keeps a monospace face.
- **Ornament.** Panel frames (gold double rule, ❦ fleurons) and arched tops for dialogs and the Stat Block header are
  pure CSS (borders, outlines, pseudo-elements), no images. Content inside panels keeps today's density apart from the
  font-size step.
- **Active turn glow.** A Theme role (`ember`) drives the glow on the tracker row and a ring on the current
  combatant's Token. The change uses a ~200 ms CSS transition, disabled under `prefers-reduced-motion`.
- **Ink palette.** A shared constant of about eight named ink colours (for example rubric, jade, lapis, gold, umber,
  violet, slate, ochre), each a single hex chosen to read on both Map backgrounds (Day parchment and Night's dimmed vellum). It replaces the new-item defaults for
  Areas, Markers and Tokens, and the Token creation colours: party → jade, monster → rubric, ad-hoc → slate. Party
  Token default comes from it too. The Area, Marker and Token editors show the palette as swatch buttons next to the
  existing colour input. No schema change; stored `color` values remain plain hex, and existing records are untouched.
- **Map.** Everything already class-based (grid, walls, doors, Routes, labels, Holes, ruler, speed ring, selection)
  moves to Map Theme roles. User colours stay as stored; label legibility over any fill comes from a Theme-coloured
  halo around labels, not from changing the fill.
- **Location type dots** keep their own seven colours but are re-picked from the Ink palette so they read on both Themes.
- **Campaign picker** gets its own book-cover layout (title in blackletter, Campaigns as volume spines/cards); the
  create and import controls keep their names and roles.
- **Slices** (for to-tickets): (1) Theme state, colour table, token rewrite of the whole stylesheet, fonts, 14px, Theme
  button, contrast test, e2e position fixes; (2) frames, top bar, dialogs; (3) Map theming + Ink palette + active-turn
  glow on Tokens; (4) Initiative tracker and Stat Block treatment; (5) Campaign picker cover; (6) polish pass over the
  remaining panels with screenshots of both Themes.

## Testing Decisions
- Good tests drive the app as a DM would and assert what the DM sees or what is stored, never class names chosen for
  styling or computed pixel colours.
- **App seam (existing):** the whole app on in-memory IndexedDB in Vitest, as in the rest of the suite.
  - Theme button: cycles Day → Night → System; its accessible name states the current choice; the root's `data-theme`
    matches; the choice survives a remount (localStorage); a change notified on the change bus is picked up; on System
    a stubbed `matchMedia` change flips the Theme.
  - Ink palette: clicking a swatch in the Area, Marker and Token editors stores that colour; new Areas/Markers get the
    palette default; Encounter Tokens get jade (party) and rubric (monster).
  - Active turn: Next turn moves the active marker (existing tracker tests extended); with reduced motion stubbed, no
    transition is applied.
  - Prior art: Shortcuts.test.tsx and Modes.test.tsx (top bar controls), MapAreas/MapMarkers/MapTokens tests (editors and
    colours typed into colour inputs), Combat tests (turn order), the localStorage-plus-change-bus tests around map
    views and selection.
- **Pure seam (new):** a contrast test over the Theme colour table: every declared text/background pair meets 4.5:1
  (body) or 3:1 (large titles, borders, focus rings) in both Themes. Also: `resolveTheme` and `nextThemeChoice` as
  plain functions.
- **Playwright:** only to repair the map and dashboard specs whose `boundingBox()` positions shift with 14px text and
  new frame widths, and to take one screenshot of each Theme (Combat, Map, picker) for the DM's review. Screenshots
  are not assertions.
- The full Vitest suite and map/dashboard e2e must pass after every slice.

## Out of Scope
- A player-facing view or theming per Campaign (Themes are per device only).
- More than two Themes, a custom-colour Theme editor, or the earlier directions (Photocopy Doom, Blue-line Module,
  Phosphor Terminal, Ember Keep, Gilded Nouveau, Brass Reliquary, Verdigris Sanctum) as Themes.
- Theme-aware user colours (storing colour names instead of hex) and recolouring existing Areas, Markers and Tokens.
- A drawn icon set replacing the glyphs.
- Animated ambience (flicker, particles, page-turn transitions).
- Layout changes to Modes, the Dashboard grid or panel contents beyond the font-size step and frames.
- Screenshot assertions in CI.
- A general Settings screen (the Theme button is the only new control).

## Further Notes
- Fonts: Grenze Gotisch and Alegreya are SIL Open Font License; record them next to the SRD attribution in the
  licence notes.
- The mock palettes are a starting point; the contrast test decides the final shades (gold text on vellum and rubric on
  leather are the likely fixes).
- `docs/agents/issue-tracker.md` doesn't exist; specs and tickets stay local files as in specs 0001–0012
  (`/setup-matt-pocock-skills` would formalise that).
