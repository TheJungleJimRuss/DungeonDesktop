# 04: Ink palette

Spec: docs/specs/0013-codex-and-night-themes.md (stories 30-35)

**What to build:** New Areas, Markers and Tokens default to Ink palette colours, about eight inks (rubric, jade, lapis, gold, umber, violet, slate, ochre) each chosen to read on both the Day parchment and Night leather Map. The Area, Marker and Token editors show the inks as swatch buttons beside the existing colour picker. Tokens added from an Encounter are jade for party members, rubric for monsters and slate for ad-hoc ones; the Party Token uses an ink that stands out on both Themes. Existing records keep their stored colours; no schema change.

**Blocked by:** 01 Theme switch and colour table

**Status:** ready-for-agent

- [ ] One shared Ink palette constant replaces the old defaults (Area, Marker, Token palette, Encounter Token colours, Party Token fill)
- [ ] Inks checked for 3:1 against both Map backgrounds in the contrast test
- [ ] Swatches with accessible names ("Ink: Jade") in the Area, Marker and Token editors; clicking one stores that hex
- [ ] Free colour input still works
- [ ] App-seam tests: swatch click stores the colour for each editor; new Area/Marker default; Encounter Tokens jade/rubric
