# 01: Theme switch and colour table

Spec: docs/specs/0013-codex-and-night-themes.md (stories 2-11, 39)

**What to build:** A sun/moon button at the right of the top bar cycles the Theme Day → Night → System (System is the default and follows the computer's light/dark setting). The choice is kept per device, survives reload, follows in other open tabs, and the first paint is already in the right Theme. Both Themes' colours live in one table of named roles (Day = Gilded Codex, Night = Night Grimoire, starting from the round-two mock shades) that the app writes into CSS variables; today's token names (bg, panel, text, muted, accent, line, danger, …) are pointed at those roles so most of the app recolours at once. A pure test checks every declared text/background pair against WCAG AA.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Theme state module: choice "day" | "night" | "system" in localStorage under the dungeon-desktop: prefix (try/catch), change-bus broadcast, resolveTheme(choice, osPrefersDark), nextThemeChoice, useTheme() → {choice, theme, cycle}
- [x] Root element carries data-theme and color-scheme of the effective Theme; applied before the first React render
- [x] On System, a change of prefers-color-scheme flips the Theme live
- [x] Top bar button: accessible name and tooltip state the current choice; one click moves to the next
- [x] Theme colour table with roles from the spec (page, panel, text, text-muted, title, rubric, gold, jade, ember, danger, warning, line, focus, map roles, party, monster, …) and declared text/background pairs with size class
- [x] Contrast test: 4.5:1 body, 3:1 large titles/borders/focus, both Themes; shades adjusted until it passes (decorative hairlines exempt)
- [x] Old token names alias the new roles; app tests (Vitest) green
- [x] App-seam tests: cycle, remount persistence, cross-tab change, matchMedia stub
