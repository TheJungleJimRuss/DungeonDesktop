# 09: Polish and Theme screenshots

Spec: docs/specs/0013-codex-and-night-themes.md (stories 41, 42)

**What to build:** No screen is left in the old look. A pass over the remaining panels and states (dice roller, character sheets and form, NPCs, Locations, Scenes, Sessions, notes, Custom Entries and paste dialog, Dashboard customiser, update prompt, Old Maps notice, empty and loading states, SRD attribution footer) in both Themes, fixing anything off-palette, cramped or unreadable. Ends with screenshots of each Theme (picker, Dashboard, Combat, Map, Party) for the DM's review.

**Blocked by:** 06 Themed Map and turn glow, 07 Initiative tracker and Stat Block, 08 Campaign picker cover

**Status:** done

- [x] Every panel and dialog checked in Day and Night; fixes made
- [x] No horizontal overflow and zero console errors on each Mode
- [x] Contrast test still green; full Vitest and e2e green (except the two known e2e failures: battle-map ruler, map-holes pillar)
- [x] Screenshots of both Themes delivered (not assertions)
- [x] Project notes updated; spec 0013 marked done
