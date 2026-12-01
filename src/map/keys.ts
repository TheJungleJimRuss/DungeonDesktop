/** Map panel keys. Single letters, claimed by the Map panel while it is shown (never registered, so they cannot clash with
 *  the window's shortcuts); like every shortcut they are ignored while typing or with a dialog open. D and 1-5 are taken
 *  by the window (Dice, Modes), so the tools avoid them. S is Snap here (user request 2026-12-01): a claim beats the window's
 *  bare-S Stat Blocks while the Map is shown, and Alt+S still opens Stat Blocks. */
export type Tool = "select" | "draw" | "circle" | "marker" | "ruler";

export const TOOL_KEYS: Record<Tool, string> = { select: "V", draw: "L", circle: "C", marker: "P", ruler: "M" };
export const FIT_KEY = "F";
export const GRID_KEY = "G";
export const SNAP_KEY = "S";
export const BATTLE_KEY = "0";
export const FIND_KEY = "/";
/** Map undo and redo (spec 0016): Cmd on macOS, Ctrl elsewhere. Typing keeps the field's own undo. */
export const UNDO_KEYS = ["Meta+Z", "Ctrl+Z"];
export const REDO_KEYS = ["Meta+Shift+Z", "Ctrl+Shift+Z", "Ctrl+Y"];
/** The Map clipboard (spec 0016). Typing keeps the field's own copy, cut and paste. */
export const COPY_KEYS = ["Meta+C", "Ctrl+C"];
export const CUT_KEYS = ["Meta+X", "Ctrl+X"];
export const PASTE_KEYS = ["Meta+V", "Ctrl+V"];

/** A combo as the help dialog and tooltips show it: Meta reads Cmd. */
const shown = (combo: string) => combo.replace(/^Meta\+/, "Cmd+");
/** Combos as shown, one per entry. */
export const keysShown = (combos: readonly string[]) => combos.map(shown);
/** Combos for a tooltip: "Cmd+Z / Ctrl+Z". */
export const shownKeys = (combos: readonly string[]) => keysShown(combos).join(" / ");
/** Combos for aria-keyshortcuts (space-separated, Ctrl spelled Control). */
export const ariaKeys = (combos: readonly string[]) => combos.map((c) => c.replace(/^Ctrl\+/, "Control+")).join(" ");

/** For the shortcut help dialog. */
export const MAP_KEYS: { keys: string[]; label: string }[] = [
  { keys: [TOOL_KEYS.select], label: "Select tool" },
  { keys: [TOOL_KEYS.draw], label: "Draw tool (Lines and Shapes)" },
  { keys: [TOOL_KEYS.circle], label: "Circle tool (drag from the centre)" },
  { keys: [TOOL_KEYS.marker], label: "Marker tool (pin)" },
  { keys: [TOOL_KEYS.ruler], label: "Ruler (measure)" },
  { keys: [GRID_KEY], label: "Show or hide the grid" },
  { keys: [SNAP_KEY], label: "Snap to grid on or off" },
  { keys: ["Shift"], label: "Hold while finishing to keep the tool (otherwise back to Select)" },
  { keys: ["Enter"], label: "Finish the Line being drawn" },
  { keys: ["Esc"], label: "Cancel drawing (or a drag), clear the measurement, drop the selection, then back to Select" },
  { keys: ["Delete", "Backspace"], label: "Delete the selection" },
  { keys: ["+", "-"], label: "Zoom in / out" },
  { keys: [BATTLE_KEY], label: "Battle scale (1x) at the view centre" },
  { keys: [FIT_KEY], label: "Fit all" },
  { keys: [FIND_KEY], label: "Find on map" },
  { keys: ["Arrows"], label: "Nudge the selection (2+ items), else move the focused Token or Party token" },
  { keys: keysShown(UNDO_KEYS), label: "Undo the last Map edit (while drawing: the last point)" },
  { keys: keysShown(REDO_KEYS), label: "Redo" },
  { keys: keysShown(COPY_KEYS), label: "Copy the selection (not the Party token)" },
  { keys: keysShown(CUT_KEYS), label: "Cut the selection" },
  { keys: keysShown(PASTE_KEYS), label: "Paste at the pointer (view centre when it is off the Map)" },
];
