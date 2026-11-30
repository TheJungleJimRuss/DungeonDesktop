# 02: Undo polish: field grouping, party location, select after undo

**What to build:** Typing in an editor field (an Area name, say) becomes one undo step, grouped until the field loses focus or after a short pause. Undoing or redoing a Party Token move also restores the Campaign's party location. After undo or redo, the items the step touched become selected (nothing if removed), and the view pans to them only when none are visible; zoom never changes. See spec 0016.

**Blocked by:** 01

**Status:** done (not committed)

- [x] Rename an Area by typing, then one undo restores the old name
- [x] Party Token drop into a linked Area, undo: Token and party location both back
- [x] Undo selects the restored item; pans only when it is off-screen; zoom unchanged
