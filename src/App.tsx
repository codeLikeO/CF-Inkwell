import { LanguageSwitch } from "@/components/LanguageSwitch";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/components/ThemeProvider";
import { t, useI18n } from "@/lib/i18n";
import { cloudMode } from "@/lib/cloud";
import { BrowserRouter, Routes, Route, Link, useLocation } from "react-router-dom";
import { Bookshelf } from "./pages/Bookshelf";
import { Editor } from "./pages/Editor";
import { Reader } from "./pages/Reader";
import { MacOSStylePreview } from "./pages/MacOSStylePreview";
import { Feather } from "lucide-react";

const Navigation = () => {
  useI18n();
  const location = useLocation();

  if (location.pathname.startsWith("/read/") || location.pathname.startsWith("/editor/") || location.pathname === "/style-preview") {
    return null;
  }

  return (
    <header className="sticky top-0 z-40 px-3 pt-3">
      <nav
        aria-label={t("主导航")}
        className="mx-auto flex h-[52px] max-w-6xl items-center justify-between gap-4 rounded-[14px] border border-[var(--mac-border-soft)] bg-[color-mix(in_srgb,var(--mac-window)_78%,transparent)] px-3 shadow-[0_1px_2px_rgba(24,24,28,0.06),0_8px_24px_rgba(24,24,28,0.05)] backdrop-blur-2xl backdrop-saturate-150 transition-colors sm:px-4"
      >
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/"
            className="flex min-h-9 shrink-0 items-center gap-2.5 rounded-[8px] text-[var(--mac-text)] focus-visible:outline-none"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-[var(--mac-accent)] text-[var(--mac-on-accent)] shadow-[0_1px_3px_rgba(40,32,20,0.28)]">
              <Feather aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="-tracking-[0.01em] text-[14px] font-semibold">CF-Inkwell</span>
          </Link>

          <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--mac-border-soft)] sm:block" />
          <span className="hidden items-center gap-1.5 text-[12px] text-[var(--mac-text-secondary)] sm:inline-flex">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--mac-green)]" />
            {cloudMode ? t("私人书房 · 云端存档") : t("本地书房 · 自动存档")}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <ThemeToggle />
          <LanguageSwitch className="h-8 w-8 min-w-8 rounded-[7px]" />
        </div>
      </nav>
    </header>
  );
};

const App = () => {
  const { isDark } = useTheme();

  return (
    <div className="min-h-screen bg-[var(--mac-canvas)] text-[var(--mac-text)] transition-colors duration-300">
      <BrowserRouter>
        <Navigation />
        <Routes>
          <Route path="/" element={<Bookshelf />} />
          <Route path="/editor/:id" element={<Editor dark={isDark} />} />
          <Route path="/read/:id" element={<Reader />} />
          <Route path="/style-preview" element={<MacOSStylePreview />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
};

export default App;
