import { LanguageSwitch } from "@/components/LanguageSwitch";
import { t, useI18n } from "@/lib/i18n";
import { cloudMode } from "@/lib/cloud";
import { BrowserRouter, Routes, Route, Link, useLocation } from "react-router-dom";
import { Bookshelf } from "./pages/Bookshelf";
import { Editor } from "./pages/Editor";
import { Reader } from "./pages/Reader";
import { useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { BookMarked, Feather, Moon, Sun } from "lucide-react";
import { loadThemePreference, saveThemePreference } from "@/lib/storage";

interface NavigationProps {
  dark: boolean;
  onToggleDark: () => void;
}

const Navigation = ({ dark, onToggleDark }: NavigationProps) => {
  useI18n();
  const location = useLocation();

  // 阅读器与编辑器采用各自专属的沉浸式工作台顶栏，避免双顶栏叠加
  if (location.pathname.startsWith("/read/") || location.pathname.startsWith("/editor/")) {
    return null;
  }

  return (
    <nav className="sticky top-0 z-40 h-16 border-b border-border/80 bg-background/85 backdrop-blur-md transition-colors">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-6">
        <div className="flex items-center gap-4">
          <Link to="/" className="group flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm transition-transform duration-300 group-hover:-rotate-6">
              <Feather className="h-4 w-4" />
            </span>
            <div className="flex flex-col leading-none">
              <span className="font-display text-lg font-semibold tracking-tight text-foreground">
                CF-Inkwell
              </span>
            </div>
          </Link>

          <span className="hidden h-4 w-px bg-border sm:inline-block" />

          <span className="hidden items-center gap-1.5 rounded-full border border-border/80 bg-card/80 px-2.5 py-1 text-[11px] text-muted-foreground sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600/80 dark:bg-emerald-400/80" />
            {cloudMode ? t("私人书房 · 云端存档") : t("本地书房 · 自动存档")}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-foreground/90 transition-colors hover:bg-accent"
          >
            <BookMarked className="h-4 w-4 text-muted-foreground" />
            {t("作品集")}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleDark}
            aria-label={dark ? t("切换到晨光书房模式") : t("切换到深夜台灯模式")}
            title={dark ? t("晨光书房") : t("深夜台灯")}
            className="rounded-full text-foreground/80 hover:bg-accent"
          >
            {dark ? <Sun className="h-4 w-4 text-muted-foreground" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </div>
    </nav>
  );
};

const App = () => {
  const [dark, setDark] = useState<boolean>(() => loadThemePreference());

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveThemePreference(dark);
  }, [dark]);

  const toggleDark = () => setDark((prev) => !prev);

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-300">
      <BrowserRouter>
        <Navigation dark={dark} onToggleDark={toggleDark} />
        <Routes>
          <Route path="/" element={<Bookshelf />} />
          <Route path="/editor/:id" element={<Editor dark={dark} onToggleDark={toggleDark} />} />
          <Route path="/read/:id" element={<Reader />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
};

export default App;
