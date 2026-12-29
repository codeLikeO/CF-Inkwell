import { useTheme } from "@/components/ThemeProvider";
import { t, useI18n } from "@/lib/i18n";

export function ThemeToggle() {
  useI18n();
  const { isDark, toggleTheme } = useTheme();
  const label = t(isDark ? "theme.switchLight" : "theme.switchDark");
  return (
    <md-icon-button aria-label={label} title={label} onClick={toggleTheme}>
      <span className={`material-symbol-icon ${isDark ? "symbol-light-mode" : "symbol-dark-mode"}`} aria-hidden="true" />
    </md-icon-button>
  );
}
