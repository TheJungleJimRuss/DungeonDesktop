# 08: Map toolbar, editors and Tokens

**What to build:** The Map tools (Select, Draw, Marker, Ruler) become text tabs with aria-pressed kept and their keys unchanged. Fit all, battle scale and zoom become text/glyph actions. The Line, Area and Marker editors follow the editor rules (no boxed buttons beyond one Main action where one exists; Delete is red text). Segment-type choices are text toggles, and Make route / Unmake route is a text action. Each Token gets a Row menu instead of its Delete box. Rename / Delete Map in the panel header become text actions (Delete red, with its confirm). The canvas itself is unchanged. Spec stories 21-22, 24, 18.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Map tools are text tabs; V/L/P/M keys and Esc behaviour are unchanged
- [ ] Line/Area/Marker editors and segment types use text actions and toggles
- [ ] Tokens have a Row menu; Map Esc/Delete claims don't fire while it is open (tested)
- [ ] Existing map vitest and e2e specs pass
- [ ] Browser-checked in Day and Night
