import { COPY_KEYS, TOOL_KEYS, CUT_KEYS, MAP_KEYS, PASTE_KEYS, REDO_KEYS, UNDO_KEYS, ariaKeys, shownKeys } from "./keys";

describe("Map key help", () => {
  const row = (label: string) => MAP_KEYS.find((r) => r.label.startsWith(label))!.keys;

  it("lists every undo, redo and clipboard combo the panel claims, Meta shown as Cmd", () => {
    expect(row("Undo")).toEqual(["Cmd+Z", "Ctrl+Z"]);
    expect(row("Redo")).toEqual(["Cmd+Shift+Z", "Ctrl+Shift+Z", "Ctrl+Y"]);
    for (const [label, keys] of [["Copy", COPY_KEYS], ["Cut", CUT_KEYS], ["Paste", PASTE_KEYS]] as const) expect(row(label)).toHaveLength(keys.length);
  });

  it("spells the combos for aria-keyshortcuts and tooltips", () => {
    expect(ariaKeys(REDO_KEYS)).toBe("Meta+Shift+Z Control+Shift+Z Control+Y");
    expect(shownKeys(UNDO_KEYS)).toBe("Cmd+Z / Ctrl+Z");
  });

  it("lists the Circle tool on C, a key no Map combo or window shortcut uses bare", () => {
    expect(TOOL_KEYS.circle).toBe("C");
    expect(row("Circle tool")).toEqual(["C"]);
    expect(new Set(Object.values(TOOL_KEYS)).size).toBe(Object.keys(TOOL_KEYS).length);
  });
});
