import { otherTheme, useTheme, type Theme } from "../theme/theme";

const LABEL: Record<Theme, string> = { day: "Day", night: "Night" };
const GLYPH: Record<Theme, string> = { day: "☀", night: "☾" };

/** Top bar sun/moon button: one click toggles Day ↔ Night. Until the first click the computer's light/dark
 *  setting decides. No keyboard shortcut of its own. */
export default function ThemeButton() {
  const { theme, toggle } = useTheme();
  const label = `Theme: ${LABEL[theme]} (click for ${LABEL[otherTheme(theme)]})`;
  return (
    <button type="button" className="text-action glyph theme-toggle" onClick={toggle} aria-label={label} title={label}>
      <span aria-hidden="true">{GLYPH[theme]}</span>
    </button>
  );
}
