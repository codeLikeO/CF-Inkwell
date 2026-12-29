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
    <header className="sticky top-0 z-40 px-2 pt-2 sm:px-4">
      <nav aria-label={t("主导航")} className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 rounded-[24px] bg-card/90 px-4 transition-colors sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Link to="/" className="flex min-h-11 shrink-0 items-center gap-3 rounded-lg text-foreground focus-visible:outline-none">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Feather aria-hidden="true" className="h-[18px] w-[18px]" />
            </span>
            <span className="font-display text-[17px] font-semibold tracking-tight">CF-Inkwell</span>
          </Link>

          <span aria-hidden="true" className="hidden h-5 w-px bg-border sm:block" />
          <span className="hidden items-center gap-2 text-sm text-muted-foreground sm:inline-flex">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            {cloudMode ? t("私人书房 · 云端存档") : t("本地书房 · 自动存档")}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <ThemeToggle />
          <LanguageSwitch className="h-11 w-11 rounded-full" />
        </div>
      </nav>
    </header>
  );
};

const App = () => {
  const { isDark } = useTheme();

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-300">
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
