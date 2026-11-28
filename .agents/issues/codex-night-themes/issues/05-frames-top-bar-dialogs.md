# 05: Frames, top bar and dialogs

Spec: docs/specs/0013-codex-and-night-themes.md (stories 1, 17-19, 37, 38)

**What to build:** The working screens look like illuminated pages. Panels get a straight gold double rule with ❦ fleurons on the corners, drawn in CSS; content inside stays as dense as now. The top bar carries the Campaign name in blackletter, Mode tabs in small caps with the current Mode marked in rubric and gold, and the Theme button. Dialogs (Global Search, confirmations, Award XP, Paste stat block, shortcut help, Map notices) get an arched top and the same frame. Focus rings are clearly visible in both Themes.

**Blocked by:** 03 Book type

**Status:** ready-for-agent

- [ ] Panel frame and fleurons on Dashboard and Mode panels, including while customising the Dashboard (resize handles still usable)
- [ ] Frames cost no grid space beyond the current border/padding (e2e drag positions unchanged or repaired)
- [ ] Top bar treatment in both Themes
- [ ] All role="dialog" surfaces use the arched dialog frame
- [ ] Full Vitest and e2e green; checked by eye in Day and Night
