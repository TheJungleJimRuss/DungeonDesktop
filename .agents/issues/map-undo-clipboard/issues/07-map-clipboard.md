# 07: Map clipboard: copy, cut, paste

**What to build:** Cmd/Ctrl+C copies the Map selection into an in-window Map clipboard; Cmd/Ctrl+X copies then deletes it (one undo step); Cmd/Ctrl+V pastes onto the Map in view, centred on the pointer (view centre if the pointer is off the Map), keeping relative layout, new ids, as the new selection, one undo step. Works across Maps and Campaigns in this window; can paste repeatedly. Copies are free-standing: Tokens free with their current name and snapped to squares, Areas/Markers without Location links, Party Token never copied; Markers' placedAt adjusted for the zoom difference so they fade as when copied. Copy and Cut join the "N selected" Row menu and single-item Row menus; Paste with nothing copied says so. Keys ignored while typing (text copy/paste wins) and listed in the ? dialog. See spec 0016.

**Blocked by:** 03

**Status:** done (not committed)

- [x] Clipboard helper tests (relative placement, new ids, link and Party Token stripping, placedAt)
- [x] Whole-app: copy on one Map, paste on another; cut + paste; paste undo; text-field Cmd+C/V untouched
- [x] Playwright: paste lands at the pointer
