import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Cloud,
  Command,
  FileText,
  FolderOpen,
  Keyboard,
  LayoutDashboard,
  Moon,
  PanelLeft,
  PenLine,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { t, useI18n } from "@/lib/i18n";
import { bookChapterCount, bookWordCount, loadBooks } from "@/lib/storage";
import type { Book } from "@/data/demo";
import "./mac-preview.css";

type NavItem = {
  label: string;
  icon: typeof LayoutDashboard;
  badge?: string;
};

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "工作区",
    items: [
      { label: "总览", icon: LayoutDashboard },
      { label: "我的作品", icon: FolderOpen, badge: "3" },
      { label: "最近编辑", icon: Clock3 },
    ],
  },
  {
    label: "工具",
    items: [
      { label: "阅读偏好", icon: BookOpen },
      { label: "键盘快捷键", icon: Keyboard },
    ],
  },
];

const percentage = (value: string) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : 0;
};

function BookRow({ book }: { book: Book }) {
  const progress = percentage(book.progress);
  return (
    <article className="mac-preview-row">
      <div className="mac-row-icon" aria-hidden="true"><FileText size={19} strokeWidth={1.8} /></div>
      <div className="mac-row-main">
        <div className="mac-row-title-line">
          <h3>{book.title}</h3>
          <span className="mac-row-badge">{book.progress}</span>
        </div>
        <p>{book.subtitle || book.description}</p>
        <div className="mac-row-meta">
          <span>{book.author}</span>
          <span aria-hidden="true">·</span>
          <span>{bookChapterCount(book)} 章节</span>
          <span aria-hidden="true">·</span>
          <span>{bookWordCount(book).toLocaleString()} 字</span>
        </div>
        <div className="mac-progress" aria-label={`创作进度 ${book.progress}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>
      <button type="button" className="mac-row-action" aria-label={`打开${book.title}`}>
        <ChevronRight size={17} strokeWidth={2} />
      </button>
    </article>
  );
}

export function MacOSStylePreview() {
  useI18n();
  const { isDark, toggleTheme } = useTheme();
  const [selected, setSelected] = useState("我的作品");
  const [search, setSearch] = useState("");
  const books = useMemo(() => loadBooks(), []);
  const filteredBooks = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return books;
    return books.filter((book) => `${book.title} ${book.author} ${book.description}`.toLowerCase().includes(query));
  }, [books, search]);

  return (
    <main className={`mac-preview-shell ${isDark ? "is-dark" : "is-light"}`}>
      <div className="mac-preview-window">
        <aside className="mac-preview-sidebar">
          <div className="mac-sidebar-topline">
            <div className="mac-app-mark"><PenLine size={16} strokeWidth={2.2} /></div>
            <div className="mac-app-name">CF-Inkwell</div>
            <button type="button" className="mac-icon-button mac-sidebar-collapse" aria-label="收起侧边栏"><PanelLeft size={16} /></button>
          </div>

          <label className="mac-search-field">
            <Search size={15} aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索" aria-label="搜索书稿" />
            <kbd><Command size={11} />K</kbd>
          </label>

          <nav className="mac-sidebar-nav" aria-label="预览导航">
            {navGroups.map((group) => (
              <div className="mac-sidebar-group" key={group.label}>
                <div className="mac-sidebar-label">{group.label}</div>
                {group.items.map(({ label, icon: Icon, badge }) => {
                  const active = selected === label;
                  return (
                    <button type="button" key={label} className={`mac-sidebar-item ${active ? "is-selected" : ""}`} onClick={() => setSelected(label)} aria-current={active ? "page" : undefined}>
                      <Icon size={16} strokeWidth={active ? 2.2 : 1.8} />
                      <span>{label}</span>
                      {badge && <span className="mac-sidebar-badge">{badge}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="mac-sidebar-footer">
            <div className="mac-sync-dot"><Cloud size={15} /></div>
            <div><strong>本地书房</strong><span>自动存档已开启</span></div>
            <CheckCircle2 size={15} className="mac-sync-check" />
          </div>
        </aside>

        <section className="mac-preview-content">
          <header className="mac-preview-toolbar">
            <div className="mac-toolbar-context"><span className="mac-toolbar-title">书房</span><ChevronRight size={14} /><span>{selected}</span></div>
            <div className="mac-toolbar-actions">
              <button type="button" className="mac-icon-button" aria-label="调整布局"><SlidersHorizontal size={16} /></button>
              <button type="button" className="mac-icon-button" onClick={toggleTheme} aria-label={isDark ? "切换浅色模式" : "切换深色模式"} title={isDark ? "浅色模式" : "深色模式"}>
                {isDark ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              <button type="button" className="mac-avatar" aria-label="账户设置"><span>李</span></button>
            </div>
          </header>

          <div className="mac-preview-scroll">
            <div className="mac-preview-inner">
              <div className="mac-heading-row">
                <div>
                  <div className="mac-eyebrow"><Sparkles size={14} /> Personal Literary Desk</div>
                  <h1>我的作品</h1>
                  <p>在安静的工作区里，继续你的故事。</p>
                </div>
                <button type="button" className="mac-blue-button"><Plus size={16} />新建作品</button>
              </div>

              <section className="mac-group mac-overview-group" aria-labelledby="preview-overview-title">
                <div className="mac-group-heading"><div><h2 id="preview-overview-title">书房概览</h2><p>今天，先从最近的章节开始。</p></div><span className="mac-group-caption">刚刚同步</span></div>
                <div className="mac-overview-grid">
                  <div className="mac-overview-card mac-overview-primary"><span className="mac-card-label">进行中的作品</span><strong>{books.length}</strong><span>部手稿</span><div className="mac-card-link">查看全部 <ChevronRight size={14} /></div></div>
                  <div className="mac-overview-card"><span className="mac-card-label">累计章节</span><strong>{books.reduce((sum, book) => sum + bookChapterCount(book), 0)}</strong><span>章节内容</span><div className="mac-card-link">最近编辑 <ChevronRight size={14} /></div></div>
                  <div className="mac-overview-card"><span className="mac-card-label">书房字数</span><strong>{books.reduce((sum, book) => sum + bookWordCount(book), 0).toLocaleString()}</strong><span>个字符</span><div className="mac-card-link">查看统计 <ChevronRight size={14} /></div></div>
                </div>
              </section>

              <section className="mac-group" aria-labelledby="preview-books-title">
                <div className="mac-group-heading"><div><h2 id="preview-books-title">最近作品</h2><p>打开一部作品，继续创作或审阅排版。</p></div><button type="button" className="mac-link-button">管理作品 <ChevronRight size={14} /></button></div>
                <div className="mac-list">{filteredBooks.map((book) => <BookRow book={book} key={book.id} />)}</div>
              </section>

              <section className="mac-group mac-preferences-group" aria-labelledby="preview-preferences-title">
                <div className="mac-group-heading"><div><h2 id="preview-preferences-title">工作区偏好</h2><p>让书房保持适合你的节奏。</p></div><Settings2 size={18} className="mac-heading-icon" /></div>
                <button type="button" className="mac-preference-row"><div className="mac-preference-icon"><Keyboard size={17} /></div><div><strong>键盘快捷键</strong><span>用快捷键快速切换章节和视图</span></div><kbd>⌘ /</kbd><ChevronRight size={16} /></button>
                <button type="button" className="mac-preference-row"><div className="mac-preference-icon"><BookOpen size={17} /></div><div><strong>阅读偏好</strong><span>纸张、字号和翻页方式</span></div><span className="mac-preference-value">标准</span><ChevronRight size={16} /></button>
              </section>

              <p className="mac-preview-note">这是风格确认页。浅色和深色共享同一套灰阶层级，蓝色只用于选中项和主要操作。</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
