# 01: Motion tokens, View Transition helper, dialogs and menus open and close

**What to build:** Spec 0018 (docs/specs/0018-motion-and-polish.md). Every overlay (each `role="dialog"`, Row menus, Global Search, the Stat Block drawer) fades in with a 4 px rise when it opens (Row menu shifts from its side, drawer slides from its edge). It fades out when it closes but leaves the DOM at once. Motion durations and easings become CSS custom properties (fast ~80, base ~160, exit ~120, slow ~250 ms). A single helper in the motion module runs a state change inside `document.startViewTransition` (with flushSync) when available and reduced motion is off; otherwise it runs it directly, and it skips a running transition first. It is the only caller of the View Transitions API. Overlays get their own view-transition-name so only they fade.

**Blocked by:** None (can start immediately)

**Status:** done (2026-12-01, not committed)

- [x] Motion tokens defined beside theme tokens; existing transitions use them where it fits
- [x] Helper unit-tested: runs inside fake startViewTransition; runs directly without it or with reduced motion (stubbed matchMedia); skips a running transition
- [x] All overlays listed in the spec enter with CSS and close through the helper
- [x] Existing "closed dialog/menu is gone" vitest assertions pass unchanged
- [x] Playwright: in Chromium a dialog's entrance animation runs and closing removes it at once during an active View Transition; with reducedMotion "reduce" no animation or View Transition runs
- [x] Browser-checked in Day and Night
