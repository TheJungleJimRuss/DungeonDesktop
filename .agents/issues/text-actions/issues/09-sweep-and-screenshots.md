# 09: Sweep and screenshots

**What to build:** The final pass. Remove the old one-off link resets (link, name-toggle, skill-toggle, pack-toggle, roster-pick, roll-link, ghost) once nothing uses them, and confirm every panel shows at most one boxed button. Check text actions and the ⋯ keep 24px click areas and wrap cleanly at phone width. Take Day and Night screenshots of each Mode. Update the project notes. Spec stories 1, 9, 51.

**Blocked by:** 01, 02, 03, 04, 05, 06, 07, 08

**Status:** ready-for-agent

- [ ] No old one-off text-button style remains; the shared styles are the only ones
- [ ] An audit of every panel finds at most one primary button per state (list any deliberate exceptions)
- [ ] Phone-width check: no overflow, 24px click areas
- [ ] Day and Night screenshots of each Mode saved under docs/
- [ ] Full vitest suite and e2e pass
