# 05: Sheet sections and tracker details slide open and closed

**What to build:** Collapsible sheet sections and a tracker row's details keep `hidden` when closed. Opening animates height from 0 (`@starting-style` + `interpolate-size: allow-keywords` where supported; elsewhere it appears). Closing goes through the View Transition helper so the body leaves at once and its snapshot slides shut. The ▸/▾ glyph becomes one arrow rotated by CSS from aria-expanded. Spec 0018.

**Blocked by:** 01

**Status:** done (not committed)

- [x] Whole-app test: a closed section's body is still hidden
- [x] Fold state still remembered per section title
- [x] Browser-checked open and close, Day and Night

Built 2026-12-01: foldMotion(el, opening, update) in src/theme/motion.ts marks the folding section/row (`data-fold`);
opening grows `.fold-body` from height 0 (@starting-style + interpolate-size), closing runs a View Transition of kind
"fold" that names the marked element vt-fold; its panel (vt-fold-panel, clips) and the sheet sections or tracker rows
beside it (match-element, class fold-sib) slide to their new places. Turn changes open/close tracker rows without
motion. Tests: motion.test.ts (foldMotion), CharacterSheets.test.tsx, CombatFeedback.test.tsx (Tracker row folds),
e2e/motion-folds.spec.ts.
