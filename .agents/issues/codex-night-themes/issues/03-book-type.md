# 03: Book type

Spec: docs/specs/0013-codex-and-night-themes.md (stories 13-16, 40)

**What to build:** The app's type becomes the book's. Grenze Gotisch (titles only: campaign name, Mode and panel titles, Stat Block and NPC names, dialog titles) and Alegreya (all other text, with italic, bold and small caps) are bundled with the app so they work offline. Body text goes from 13px to 14px; buttons and Mode tabs use small caps; HP, initiative, AC and ability scores use tabular figures; kbd keeps a monospace face.

**Blocked by:** 02 Stylesheet on Theme colours

**Status:** ready-for-agent

- [ ] Fonts self-hosted (no third-party request) and present in the production build's precache list
- [ ] Blackletter only on the title roles listed above
- [ ] 14px body, small caps controls, tabular numbers where digits line up
- [ ] SIL OFL licence noted beside the SRD attribution notes
- [ ] e2e specs whose boundingBox positions moved (dashboard drag, map markers, battle map, map scale) repaired; full Vitest and e2e green
- [ ] Offline e2e still passes
