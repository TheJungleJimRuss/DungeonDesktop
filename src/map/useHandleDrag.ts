import { useRef } from "react";
import type { Pt } from "./geometry";

type ClientPoint = { clientX: number; clientY: number };

/** The pointer wiring shared by the Map's drag handles (scale corners, Circle handles): a primary-button press on handle `key` captures
 *  the pointer (stopping it reaching the canvas) and calls `onStart`; moves call `onMove` and the release `onDrop` with the pointer's svg
 *  point; a cancelled pointer or lost capture (or a release with no point) calls `onCancel`. The active handle lives in a ref, so the
 *  lostpointercapture that follows a release already sees the drag ended. Spread `drag(key)` onto the handle element. */
export function useHandleDrag<K>(svgPoint: (e: ClientPoint) => Pt | null, on: {
  onStart: (key: K, at: Pt) => void; onMove: (key: K, at: Pt) => void; onDrop: (key: K, at: Pt) => void; onCancel: () => void;
}) {
  const active = useRef<K | null>(null);
  const end = () => { active.current = null; on.onCancel(); };
  return (key: K) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      if (e.button !== 0) return;
      const q = svgPoint(e);
      if (!q) return;
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      active.current = key; on.onStart(key, q);
    },
    onPointerMove: (e: React.PointerEvent) => { if (active.current === key) { const q = svgPoint(e); if (q) on.onMove(key, q); } },
    onPointerUp: (e: React.PointerEvent) => { if (active.current === key) { const q = svgPoint(e); active.current = null; if (q) on.onDrop(key, q); else on.onCancel(); } },
    onPointerCancel: () => { if (active.current === key) end(); },
    onLostPointerCapture: () => { if (active.current === key) end(); },
  });
}
