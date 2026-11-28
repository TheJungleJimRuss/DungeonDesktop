import { INKS, inkOf } from "../theme/inks";

/** The Ink palette as one-click swatch buttons ("Ink: Jade"), shown beside a free colour input. The swatch matching
 *  `value` is pressed; any other colour presses none. `onPick` gets the ink's hex. */
export function InkSwatches({ value, onPick }: { value: string | undefined; onPick: (hex: string) => void }) {
  const current = inkOf(value)?.id;
  return (
    <span className="ink-swatches" role="group" aria-label="Ink palette">
      {INKS.map((ink) => (
        <button key={ink.id} type="button" className="ink-swatch" aria-label={`Ink: ${ink.label}`} title={ink.label}
          aria-pressed={current === ink.id} style={{ background: ink.hex }} onClick={() => onPick(ink.hex)} />
      ))}
    </span>
  );
}
