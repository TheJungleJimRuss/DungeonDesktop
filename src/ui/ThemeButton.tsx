import { nextThemeChoice, useTheme, type ThemeChoice } from "../theme/theme";

const LABEL: Record<ThemeChoice, string> = { day: "Day", night: "Night", system: "System" };
const GLYPH: Record<ThemeChoice, string> = { day: "☀", night: "☾", system: "◐" };

/** Top bar sun/moon button: one click moves Day → Night → System. No keyboard shortcut of its own. */
export default function ThemeButton() {
  const { choice, cycle } = useTheme();
  const label = `Theme: ${LABEL[choice]} (click for ${LABEL[nextThemeChoice(choice)]})`;
  return (
    <button type="button" className="theme-toggle" onClick={cycle} aria-label={label} title={label}>
      <span aria-hidden="true">{GLYPH[choice]}</span>
    </button>
  );
}
