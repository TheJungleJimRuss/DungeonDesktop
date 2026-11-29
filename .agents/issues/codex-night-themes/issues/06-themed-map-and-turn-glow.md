# 06: Themed Map and turn glow

Spec: docs/specs/0013-codex-and-night-themes.md (stories 22-25, 27-29)

**What to build:** The Map is drawn as part of the book: parchment in both Themes (Night uses a slightly dimmed vellum; the Map's ink colours are the Day ones in both Themes), with Theme colours for the grid, walls, doors, Routes, Holes, ruler, speed ring, selection handles and edit overlays. Area, Marker and Route labels get a Theme-coloured halo so they stay readable over any stored fill. The current combatant glows like embers: its Initiative row and a ring around its Token. When the DM presses Next turn the glow fades to the next combatant over about 200 ms, instantly with reduced motion.

**Blocked by:** 02 Stylesheet on Theme colours, 04 Ink palette

**Status:** ready-for-agent

- [ ] All class-based Map elements on Map Theme roles; stored user colours untouched
- [ ] Label halo keeps labels readable at every zoom and over any fill, in both Themes
- [ ] Ember glow on the active row and a ring on the active combatant's Token, both from the ember role
- [ ] ~200 ms transition, none under prefers-reduced-motion (app-seam test with stubbed matchMedia)
- [ ] Next turn moves the glow (tracker tests extended); map Vitest and e2e green
