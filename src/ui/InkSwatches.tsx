import { INKS, inkOf } from "../theme/inks";

/** The Ink palette as one-click swatch buttons ("Ink: Jade"), shown beside a free colour input. The swatch matching
 *  `value` is pressed; any other colour presses none. `onPick` gets the ink's hex, only when it differs from `value`.
 *  `label` names the group, so several on one screen are told apart ("Ink palette for Rock"). */
export function InkSwatches({ value, onPick, label = "Ink palette" }: { value: string | undefined; onPick: (hex: string) => void; label?: string }) {
  const current = inkOf(value)?.id;
  return (
    <span className="ink-swatches" role="group" aria-label={label}>
      {INKS.map((ink) => (
        <button key={ink.id} type="button" className="ink-swatch" aria-label={`Ink: ${ink.label}`} title={ink.label}
          aria-pressed={current === ink.id} style={{ background: ink.hex }} onClick={() => { if (current !== ink.id) onPick(ink.hex); }} />
      ))}
    </span>
  );
}
