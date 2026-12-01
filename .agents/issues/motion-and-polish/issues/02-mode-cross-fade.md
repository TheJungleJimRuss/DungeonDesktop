# 02: Mode changes cross-fade

**What to build:** Switching Mode (Alt+1-5, Continue in <Mode>) and going to/from the Dashboard (Esc) cross-fades the content area (~180 ms) through the View Transition helper, after confirmLeave passes (cancelling leaves the screen untouched). The top bar has its own view-transition-name with no animation so it stays still. The Map works the moment the change ends. Spec 0018.

**Blocked by:** 01

**Status:** done (not committed)

- [x] Mode and Dashboard changes go through the helper after confirmLeave
- [x] Top bar stays still; content cross-fades
- [x] Existing Modes tests pass unchanged
- [x] Playwright: a Mode change runs a View Transition; none under reduced motion
- [x] Browser-checked, including the Map right after a change

**Changed after build (2026-12-01):** the View Transition cross-fade swallowed clicks (Chromium hit-tests the transition layer as the page root, `pointer-events:none` doesn't help), breaking 18 Map e2e tests. Replaced with a Web Animations fade-in of the content area (`fadeIn` in the motion module); the DM chose this. e2e/motion-modes.spec.ts now checks the fade, no View Transition, and a Map click during the fade.

**Changed again (2026-12-01):** the DM found the fade harsh. A Mode change now slides sideways: a copy of the old content (`.mode-leaving`, inert, aria-hidden) slides out while the new content slides in from the other side (40px, Web Animations; forward in the Mode order slides left, back slides right). e2e map helpers wait for the slide before measuring the canvas.
