# 0018 Motion and polish

Status: approved 2026-12-01
Source: user request 2026-12-01 ("Add animations transitions and polish to the site."). Settled in a grilling session
the same day. No new domain terms, so GLOSSARY.md is unchanged, and no ADR is needed.

## Problem Statement
The app moves in hard cuts. Dialogs, Row menus and Global Search appear and vanish in a single frame. Switching Mode
swaps the whole layout at once. When the DM deals damage, the HP number changes with nothing to draw the eye, so in a
busy encounter it's easy to miss which row changed. New rows pop into lists, and collapsible sheet sections snap open.
Taken together the app feels abrupt next to its carefully styled Gilded Codex / Night Grimoire look. There are also
small inconsistencies in spacing, alignment and focus states that nobody has checked as a whole.

## Solution
A quiet, quick motion layer (about 80-250 ms) across the app's chrome, followed by a UI audit:

- Dialogs, Row menus and Global Search fade in and rise slightly when they open. They fade out when they close, but they
  leave the page at once, so keyboard shortcuts and the DM's next click are never held up.
- Switching Mode, or going between the Dashboard and a Mode, fades the new content in. The top bar stays still.
- When a combatant or Party member takes damage or is healed, the HP bar slides to its new width and the row or card
  briefly tints red (damage) or green (healing). When the turn moves to a row that is off-screen in the tracker, the
  tracker scrolls smoothly to it.
- New rows ease in. Collapsible sheet sections and a tracker row's details slide open and closed, and the ▸/▾ arrow
  rotates.
- Buttons sink very slightly when pressed.
- With the OS's reduced-motion setting on, all of this is instant. Browsers without View Transitions get instant closes
  and Mode changes but keep the CSS entrances.
- Last, design, UX and accessibility audits of the running app produce a ranked findings list with screenshots. The DM
  picks which findings to fix.

## User Stories
1. As a DM, I want a dialog to fade in and rise a few pixels when it opens, so that I notice it without a jarring cut.
2. As a DM, I want a dialog to fade out when I close it, so that closing feels as deliberate as opening.
3. As a DM, I want a closed dialog to stop blocking shortcuts the instant I close it, so that the animation never slows
   me down mid-session.
4. As a DM, I want a Row menu to fade in from the side it opens on, so that it feels attached to its row.
5. As a DM, I want a Row menu to fade out when I pick an item, press Esc or click away, so that it doesn't just blink
   out.
6. As a DM, I want Global Search (Ctrl/Cmd+K) to fade in over a dimming backdrop, so that it reads as a layer above the
   app.
7. As a DM, I want the shortcut help (?) to open and close with the same motion as other dialogs, so that the app feels
   consistent.
8. As a DM, I want the confirm dialogs (delete NPC, delete Location, delete Campaign, overwrite on import, Quick add,
   Stat Block picker, Paste stat block, old Maps notice) to share that motion, so that every dialog behaves alike.
9. As a DM, I want the Award XP step to fade in inside the tracker, so that it reads as the next step of ending the
   encounter.
10. As a DM, I want the Stat Block side drawer to slide in from its edge, so that I can tell where it came from.
11. As a DM, I want switching Mode with Alt+1-5 to fade the new content in, so that I keep my bearings.
12. As a DM, I want going to and from the Dashboard (Esc, Continue in <Mode>) to fade in too, so that every Mode
    change feels the same.
13. As a DM, I want the top bar to stay still during a Mode change, so that the frame of the app feels solid.
14. As a DM, I want the Map to keep working even while a Mode change fades in, so that the fade never gets in the way
    of the Map.
15. As a DM, I want the unsaved-changes prompt to come before any Mode change animation, so that cancelling it leaves
    the screen untouched.
16. As a DM, I want an HP bar to slide to its new width when HP changes, so that I can see how big the hit was.
17. As a DM, I want a combatant's row to tint red briefly when it takes damage, so that I can see at a glance who was
    hit.
18. As a DM, I want a row to tint green briefly when it is healed, so that healing is just as easy to spot.
19. As a DM, I want the same flash on the Player card and Party roster cards, so that HP changes read the same
    everywhere.
20. As a DM, I want the flash to show however the HP changed (tracker, Player card, Map Token or another tab), so that
    I never miss a change.
21. As a DM, I want no flash when a list first loads or an encounter opens, so that only real changes draw my eye.
22. As a DM, I want damage that does nothing (immune) not to flash, so that the flash means HP actually moved.
23. As a DM, I want Bloodied, Dying and Defeated badges to fade in with the flash rather than adding their own effects,
    so that combat stays calm to read.
24. As a DM, I want the tracker to scroll the new active row into view when I press Next or Previous turn, so that I
    don't have to hunt for whose turn it is in a long encounter.
25. As a DM, I want no scrolling when the active row is already visible, so that the list doesn't jump about.
26. As a DM, I want the gold turn glow to keep its existing 200 ms fade, so that nothing I already like changes.
27. As a DM, I want a combatant I add to the tracker to ease in, so that I can see where it landed in initiative order.
28. As a DM, I want a new Party member, NPC or sheet entry to ease in, so that I can see what I just added.
29. As a DM, I want a removed row to disappear at once, so that removing never feels laggy.
30. As a DM, I want a sheet section to slide open and closed when I click its title, so that folding feels physical.
31. As a DM, I want the ▸/▾ arrow to rotate as a section opens or closes, so that the control shows its state as it
    changes.
32. As a DM, I want a tracker row's details to slide open and closed the same way, so that the tracker matches the
    sheets.
33. As a DM using a screen reader, I want a closed section to stay hidden from assistive tech, so that the animation
    changes nothing about what I hear.
34. As a DM, I want inline confirms (Remove? Yes/No, End encounter) to fade in where the button was, so that the swap
    is easy to follow.
35. As a DM, I want buttons and text actions to sink about 1 px when pressed, so that clicks feel answered.
36. As a DM, I want checkboxes, radios and hover fades to keep working as they do now, so that the new motion matches
    what's already there.
37. As a DM with reduced motion turned on in my OS, I want every new animation to be instant, so that the app is
    comfortable for me.
38. As a DM with reduced motion on, I want turn changes to jump to the active row without smooth scrolling, so that
    nothing glides.
39. As a DM on a browser without View Transitions, I want closes and Mode changes to be instant rather than broken, so
    that the app still works.
40. As a DM, I want motion to look right in both Day and Night themes, so that neither feels unfinished.
41. As a DM, I want no animation to cause layout shift or flicker in the panels around it, so that the Dashboard grid
    stays steady.
42. As a DM, I want the app to stay as small and fast offline as it is now, so that no animation library is added.
43. As a DM, I want a ranked list of design, UX and accessibility problems with screenshots, so that I can choose what
    to polish.
44. As a DM, I want to pick which audit findings get fixed, so that nothing changes layout or wording without my say.
45. As a DM, I want keyboard focus to be clearly visible everywhere after the audit, so that I can drive the app from
    the keyboard.

## Implementation Decisions
- **No new dependency.** Motion is plain CSS (keyframes, transitions, `@starting-style` where entrances need it) plus
  the browser's View Transitions API. No animation library.
- **Motion tokens.** The durations and easings become CSS custom properties beside the theme tokens: fast (~80 ms,
  press), base (~160 ms, entrances), exit (~120 ms, View Transition fades), slow (~250 ms, HP bar). The existing
  TURN_FADE_MS stays as it is.
- **One View Transition helper** sits in the motion module beside useReducedMotion: "run this state change inside a
  View Transition". It runs the update synchronously, with React's flushSync, inside `document.startViewTransition`
  when that exists and reduced motion is off. Otherwise it just runs the update. If a transition is already running, it
  skips that one first. This is the only place that calls the View Transitions API.
- **Dialog and menu exits** call the helper around the state change that unmounts them. The element leaves the DOM at
  once, which keeps the shortcut-pause check (it looks for any dialog or menu in the DOM) and the tests that expect it
  gone correct. The browser fades a snapshot out. Each overlay gets its own view-transition-name so only the overlay
  fades and the rest of the page doesn't flash. Entrances are a CSS keyframe (opacity plus a 4 px rise; a Row menu
  shifts horizontally from its side; the drawer slides from its edge). This covers every `role="dialog"` overlay, Row
  menus, Global Search and the Stat Block drawer.
- **Mode changes.** (Changed 2026-12-01 during the build.) The Dashboard's Mode selection, after confirmLeave
  passes, fades the content area in over ~180 ms with the Web Animations API; the top bar is not animated. It is not a
  View Transition: while one runs, Chromium sends every click to the page root, so a DM clicking the Map right after
  Alt+2 lost the click (and 18 Map e2e tests failed). Dialog, menu and fold closes keep their short View Transitions,
  accepting that a click in those ~120-160 ms is lost.
- **HP change feedback.** A small hook compares a combatant's or member's HP with its previous rendered value (keyed
  by id). When HP drops it sets a damage flash state, and when HP rises a heal flash state, for about 600 ms, exposed
  as a class and a data attribute on the row or card. It never fires on first render. Because it watches rendered
  data, it also catches changes from another tab, a Map Token or the Player card. The HP bar's inner width gets a
  ~250 ms ease. The tracker row, the Player card and the roster card use the hook. State badges just get the base
  entrance.
- **Turn scroll.** When the active combatant changes, the tracker scrolls that row into view with `block: "nearest"`,
  smoothly unless reduced motion is on, and only if the row is not already fully visible.
- **Rows ease in** with a CSS entrance (opacity plus a small rise) on the rows of the tracker, Party roster, NPC list
  and sheet sub-lists. There are no exit animations, so lists keyed by index stay safe.
- **Folds.** Sheet sections and tracker details keep `hidden` when closed, so assistive tech and the tests are
  unchanged. Opening animates height from 0 with `@starting-style` and `interpolate-size: allow-keywords` where
  supported (elsewhere it just appears). Closing goes through the View Transition helper, so the body leaves at once
  and its snapshot slides shut. The ▸/▾ glyph becomes one arrow rotated by CSS from aria-expanded.
- **Press.** `:active` on buttons, `.primary`, `.text-action` and `.text-toggle` translates by 1 px (about 80 ms).
  Map canvas items are not touched.
- **Reduced motion.** The existing global reduced-motion rule stays the single CSS switch, and the helper checks
  prefersReducedMotion() itself. No in-app setting is added.
- **Map is out of scope.** No View Transition names on Map items, no Map animations.
- **UI audit (last ticket).** Run the design-engineering, UX and accessibility audits against the running app in Day
  and Night at desktop width. Write a ranked findings file with screenshots under `docs/audits/`, then stop for the DM
  to pick. The picked fixes are added as follow-up tickets under this spec.

## Testing Decisions
- Good tests drive the app as a user and check visible behaviour: what is in the DOM, its state attributes and
  classes. They don't check CSS values, durations or the helper's internals.
- **Whole-app seam (jsdom, in-memory IndexedDB, existing).** jsdom has no `startViewTransition` and no `matchMedia`, so
  everything runs instantly there and the ~25 existing "closed dialog/menu is gone" assertions must keep passing
  unchanged. New tests:
  - Dealing damage to a combatant puts the damage flash state on its row, and healing puts the heal flash state.
  - No flash on first load.
  - No flash for immune damage.
  - The Player card flashes when HP is changed from the tracker.
  - Next turn calls scrollIntoView on the new active row (stubbed, since jsdom lacks it).
  - A closed sheet section's body is still hidden.
  Prior art: CombatHp, CharacterSheets and SheetCard tests.
- **Helper unit test.** With a fake `startViewTransition` the update runs inside it. Without one, or with reduced motion
  on (stubbed matchMedia), the update runs directly. A second call skips the running transition. Prior art: the
  animation test that stubs rAF and matchMedia for Map zoom.
- **Playwright (only what jsdom can't show).**
  - In Chromium, opening a dialog starts an entrance animation, and closing it removes the dialog at once while a View
    Transition is active.
  - A Mode change runs a View Transition.
  - With `emulateMedia({ reducedMotion: "reduce" })`, no animations run and no View Transition starts.
  Prior art: e2e/map-scale.spec.ts (animated step).
- Browser-check Day and Night by hand with screenshots for the visual feel.

## Out of Scope
- Any animation on the Map canvas (Find/Fit pans, Token moves, selection), beyond the existing zoom animation.
- Exit animations for removed list rows.
- Floating damage numbers and distinct per-state effects (Dying pulse, Defeated dim).
- A pulse on "Round N" when a new round starts.
- An in-app "reduce motion" setting.
- Page-turn, shimmer or other showy bookish effects.
- Fixing audit findings before the DM has picked them.

## Further Notes
- Safari and Firefox support for same-document View Transitions and `interpolate-size` varies. Without them,
  closes, Mode changes and fold heights are instant by design, never broken.
- A View Transition makes the page non-interactive for its duration, which is why exits are kept to ~120 ms and Mode
  changes to ~180 ms.
- `docs/agents/issue-tracker.md` doesn't exist. Like earlier specs, this one and its tickets are local files.
