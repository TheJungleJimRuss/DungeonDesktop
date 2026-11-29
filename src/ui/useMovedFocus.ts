import { useEffect, useState } from "react";

/** After Move up / Move down from a Row menu, focus returns to the moved item's ⋯ once the new order has landed (the
 *  save is async, and moving a list item's DOM node can drop its focus). `ids` is the list's current order and
 *  `domId(id)` the element id of the item that holds the ⋯. Call the returned function with the item's id just before
 *  the move. */
export function useMovedFocus(ids: string[] | undefined, domId: (id: string) => string) {
  const [moved, setMoved] = useState<{ id: string; from: number } | null>(null);
  const order = ids?.join("\n");
  useEffect(() => {
    if (!moved || !ids) return;
    if (ids.indexOf(moved.id) === moved.from) return;
    setMoved(null);
    document.getElementById(domId(moved.id))?.querySelector<HTMLElement>(".row-menu-trigger")?.focus();
  }, [order, moved]); // `order` stands in for `ids`, which is a fresh array each render
  return (id: string) => setMoved({ id, from: ids?.indexOf(id) ?? -1 });
}

/** A short label for an item with no name (a note): its first few words, with "…" when there are more. */
export function firstWords(text: string, count = 5): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length > count ? `${words.slice(0, count).join(" ")}…` : words.join(" ");
}
