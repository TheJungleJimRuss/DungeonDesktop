# 02: Stylesheet on Theme colours

Spec: docs/specs/0013-codex-and-night-themes.md (stories 12, 26, 38, 41, 42)

**What to build:** Every screen reads correctly in both Themes. All colour literals left in the stylesheet (about 59 distinct values: body gradient, button gradients, HP state colours, ruler, update prompt, …), the colour mixes that assume a dark page (mixing toward white or transparent) and the black shadows move onto Theme roles. The four layered token blocks collapse into the one set fed by the colour table, and the temporary aliases from 01 go. Fonts and layout are still today's.

**Blocked by:** 01 Theme switch and colour table

**Status:** ready-for-agent

- [ ] No colour literals in the stylesheet outside the Theme roles (white/black only where deliberately Theme-independent, commented)
- [ ] Old aliases removed; one token set
- [ ] HP ok/bloodied/down, Dying, Defeated, conditions and focus rings distinct in both Themes (roles added to the contrast test)
- [ ] Location type dots re-picked so they read on both Themes
- [ ] Class names unchanged; full Vitest suite and map/dashboard e2e green
- [ ] Checked by eye in the browser in Day and Night (Dashboard, Combat, Map, Party, Prep)
