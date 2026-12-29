import { Dialog } from "@/components/Dialog";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { t, useI18n, type MessageKey } from "@/lib/i18n";
import { readPreference, writePreference } from "@/lib/workspace-preferences";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Book, BookCoverStyle, COVER_THEMES } from "@/data/demo";
import {
  createNewBook,
  estimateReadingMinutes,
  getBookWordCount,
  loadBooks,
} from "@/lib/storage";
import {
  BookOpen,
  Clock,
  Check,
  Feather,
  FileText,
  LayoutGrid,
  List,
  PenLine,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";

const COVER_KEYS: BookCoverStyle[] = ["ink", "forest", "burgundy", "indigo", "ochre"];

const parseProgress = (progress: string): number => {
  const n = parseInt(progress.replace("%", ""), 10);
  return Number.isNaN(n) ? 0 : Math.min(100, Math.max(0, n));
};

interface BookCoverThumbProps {
  book: Book;
  size?: "md" | "lg" | "featured";
}

const BookCoverThumb = ({ book, size = "md" }: BookCoverThumbProps) => {
  useI18n();
  const theme = COVER_THEMES[book.coverStyle || "ink"];
  const isLarge = size === "lg";

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-r-md rounded-l-[3px] bg-gradient-to-br ${theme.bg} shadow-book transition-all duration-500 group-hover:-translate-y-1 group-hover:shadow-book-hover ${
        isLarge ? "h-52 w-36" : size === "featured" ? "h-40 w-28" : "h-44 w-[118px]"
      }`}
    >
      {/* 精装书脊折痕与高光 */}
      <div className={`absolute inset-y-0 left-0 w-3 ${theme.spine} opacity-85`} />
      <div className="absolute inset-y-0 left-3 w-[1px] bg-white/15" />
      <div className="absolute inset-y-0 left-[14px] w-[2px] bg-black/35" />

      {/* 细腻纹理光泽 */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "radial-gradient(circle at 80% 15%, rgba(255,244,220,0.45), transparent 55%)",
        }}
      />

      {/* 烫金细边框装帧 */}
      <div
        className={`relative flex h-full flex-col justify-between border ${theme.border} m-2.5 ml-5 rounded-[2px] p-2.5`}
      >
        <div className="flex items-center justify-between">
          <span className={`text-[9px] uppercase tracking-[0.2em] ${theme.accent}`}>
            {book.genre || t("手稿")}
          </span>
          <span className={`h-1 w-1 rounded-full bg-current ${theme.accent}`} />
        </div>

        <div className="my-auto py-1">
          <h3
            className={`font-serif font-semibold leading-snug tracking-wide ${theme.text} ${
              isLarge ? "text-lg" : "text-[15px]"
            }`}
          >
            {book.title}
          </h3>
          {book.subtitle && (
            <p className={`mt-1 line-clamp-2 text-[10px] leading-relaxed ${theme.subtext}`}>
              {book.subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 pt-1.5">
          <span className={`text-[10px] tracking-widest ${theme.subtext}`}>{t("book.by", { author: book.author })}</span>
        </div>
      </div>

      {/* 右侧微微露出的书页厚度层叠线 */}
      <div className="pointer-events-none absolute inset-y-1 right-0 w-[3px] bg-gradient-to-b from-[#ebe3d3]/75 via-[#f6f1e6]/85 to-[#ded4c1]/75 opacity-80" />
    </div>
  );
};

export const Bookshelf = () => {
  useI18n();
  const navigate = useNavigate();
  const [books, setBooks] = useState<Book[]>(() => loadBooks());
  const [query, setQuery] = useState("");
  const [activeGenre, setActiveGenre] = useState<string>("__all__");
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [view, setView] = useState(() => readPreference<'cards' | 'list'>(
    'cf-inkwell:bookshelf-view:v1', 'cards', (value): value is 'cards' | 'list' => value === 'cards' || value === 'list'
  ));
  const changeView = (next: 'cards' | 'list') => {
    setView(next); writePreference('cf-inkwell:bookshelf-view:v1', next);
  };

  // 新建作品表单状态
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [author, setAuthor] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [coverStyle, setCoverStyle] = useState<BookCoverStyle>("forest");

  const genres = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => {
      if (b.genre) set.add(b.genre);
    });
    return ["__all__", ...Array.from(set)];
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books.filter((book) => {
      const matchGenre = activeGenre === "__all__" || book.genre === activeGenre;
      const matchQuery =
        !q ||
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.description.toLowerCase().includes(q);
      return matchGenre && matchQuery;
    });
  }, [books, query, activeGenre]);

  const totalWords = useMemo(
    () => books.reduce((sum, b) => sum + getBookWordCount(b), 0),
    [books]
  );

  const totalChapters = useMemo(
    () => books.reduce((sum, b) => sum + b.chapters.length, 0),
    [books]
  );

  const featuredBook = books[0];

  const handleCreateBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const created = createNewBook({
      title,
      subtitle,
      author: author ?? "",
      description,
      coverStyle,
    });
    setBooks(loadBooks());
    setShowCreateModal(false);
    setTitle("");
    setSubtitle("");
    setDescription("");
    navigate(`/editor/${created.id}`);
  };

  return (
    <div className="paper-grain min-h-[calc(100vh-64px)]">
      <div className="mx-auto max-w-6xl space-y-10 px-6 py-10">
        {/* 顶部书房抬头 + 创作概览 */}
        <header className="flex flex-col justify-between gap-6 border-b border-border/80 pb-8 md:flex-row md:items-end">
          <div className="space-y-2.5">
            <p className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.22em] text-amberink">
              <Sparkles className="h-3.5 w-3.5" />
              {t("Personal Literary Desk")}
            </p>
            <h1 className="font-serif text-4xl font-semibold tracking-tight text-foreground">
              {t("私人书架与手稿集")}
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
              {t("安静落笔，即时成书。在纸墨之间打磨每一个章节，并随时以手工翻页的方式审阅你的作品。")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-5 rounded-xl border border-border/80 bg-card/90 px-5 py-3 shadow-sm">
              <div>
                <div className="text-[11px] text-muted-foreground">{t("在写作品")}</div>
                <div className="font-serif text-xl font-semibold text-foreground">
                  {books.length} <span className="text-xs font-normal text-muted-foreground">{t("部")}</span>
                </div>
              </div>
              <div className="h-7 w-px bg-border" />
              <div>
                <div className="text-[11px] text-muted-foreground">{t("累计章节")}</div>
                <div className="font-serif text-xl font-semibold text-foreground">
                  {totalChapters} <span className="text-xs font-normal text-muted-foreground">{t("章")}</span>
                </div>
              </div>
              <div className="h-7 w-px bg-border" />
              <div>
                <div className="text-[11px] text-muted-foreground">{t("书房字数")}</div>
                <div className="font-serif text-xl font-semibold text-foreground">
                  {totalWords.toLocaleString()}
                </div>
              </div>
            </div>

            <Button
              size="lg"
              onClick={() => setShowCreateModal(true)}
              className="h-12 rounded-xl px-6 font-medium shadow-md"
            >
              <Plus className="h-4 w-4" />
              {t("新建作品")}
            </Button>
          </div>
        </header>

        {/* 继续上次写作 · 焦点精装书卡 */}
        {featuredBook && (
          <section data-featured-book className="group relative overflow-hidden rounded-2xl border border-border/90 bg-card/95 p-5 shadow-sm transition-shadow hover:shadow-md md:p-6">
            <div
              className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full opacity-30 blur-3xl"
              style={{
                background:
                  "radial-gradient(circle, hsl(var(--muted-foreground) / 0.035), transparent 70%)",
              }}
            />

            <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
              <div
                className="cursor-pointer self-center md:self-auto"
                onClick={() => navigate(`/read/${featuredBook.id}`)}
              >
                <BookCoverThumb book={featuredBook} size="featured" />
              </div>

              <div className="flex min-w-0 flex-1 flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 font-medium text-secondary-foreground">
                      <Feather className="h-3 w-3 text-amberink" />
                      {t("最近伏案写作")}
                    </span>
                    <span>{t("book.updated", { date: featuredBook.lastEdited })}</span>
                    <span>·</span>
                    <span>{t("book.chapterCount", { count: featuredBook.chapters.length })}</span>
                    <span>·</span>
                    <span>{t("book.approxChars", { count: getBookWordCount(featuredBook).toLocaleString() })}</span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-3">
                    <h2 className="break-words font-serif text-2xl font-semibold tracking-tight text-foreground">
                      {featuredBook.title}
                    </h2>
                    {featuredBook.subtitle && (
                      <span className="font-serif text-sm text-muted-foreground">
                        —— {featuredBook.subtitle}
                      </span>
                    )}
                  </div>

                  <p className="line-clamp-2 max-w-2xl text-sm leading-7 text-muted-foreground">
                    {featuredBook.description}
                  </p>
                </div>

                {/* 进度条 + 动作按钮 */}
                <div className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="w-full max-w-xs space-y-1.5">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>{t("创作进度")}</span>
                      <span className="font-medium text-foreground">{featuredBook.progress}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{ width: `${parseProgress(featuredBook.progress)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button
                      onClick={() => navigate(`/editor/${featuredBook.id}`)}
                      className="hidden rounded-lg px-5 md:inline-flex"
                    >
                      <PenLine className="h-4 w-4" />
                      {t("继续写作")}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => navigate(`/read/${featuredBook.id}`)}
                      className="rounded-lg border-border/90 bg-background/60 px-5"
                    >
                      <BookOpen className="h-4 w-4" />
                      {t("翻书审阅")}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 书架筛选与搜索栏 */}
        <section className="space-y-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              {genres.map((g) => {
                const active = g === activeGenre;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setActiveGenre(g)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "border border-border/70 bg-card/80 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    {g === "__all__" ? t("全部") : g}
                  </button>
                );
              })}
            </div>

            <div className="flex w-full items-center gap-2 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("检索书名、作者或简介…")}
                className="h-9 w-full rounded-lg border border-border/90 bg-card/90 pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary/60 focus:ring-2 focus:ring-ring/20"
              />
            </div>
            <div role="group" aria-label={t('shelf.view')} className="flex shrink-0 gap-0.5 rounded-lg border border-border bg-card p-0.5">
              <Button variant={view === 'cards' ? 'secondary' : 'ghost'} size="icon" className="h-8 w-8"
                aria-label={t('shelf.cards')} title={t('shelf.cards')} aria-pressed={view === 'cards'} onClick={() => changeView('cards')}><LayoutGrid /></Button>
              <Button variant={view === 'list' ? 'secondary' : 'ghost'} size="icon" className="h-8 w-8"
                aria-label={t('shelf.list')} title={t('shelf.list')} aria-pressed={view === 'list'} onClick={() => changeView('list')}><List /></Button>
            </div>
            </div>
          </div>

          {/* 精装书架陈列网格 */}
          {filteredBooks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 py-16 text-center">
              <p className="font-serif text-lg text-foreground">{t("书架上没有找到匹配的手稿")}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("尝试更换关键词，或直接新建一部作品开始创作。")}
              </p>
            </div>
          ) : view === 'list' ? (
            <div data-bookshelf-view="list" className="overflow-hidden rounded-2xl border border-border bg-card/90 shadow-sm">
              {filteredBooks.map(book => <article key={book.id} className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3 border-b border-border/70 px-5 py-4 last:border-b-0 hover:bg-muted/40">
                <div className="min-w-0 flex-1 basis-48">
                  <h3 className="truncate font-serif text-lg font-semibold" title={book.title}>{book.title}</h3>
                  <p className="mt-1 truncate text-xs text-muted-foreground" title={book.author}>{book.author} · {t('book.updated', { date: book.lastEdited })}</p>
                  <p className="mt-1 truncate text-sm text-muted-foreground" title={book.description}>{book.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>{t('book.stats', { chapters: book.chapters.length, characters: getBookWordCount(book).toLocaleString() })}</span>
                  <span className="rounded-md bg-secondary px-2 py-1 text-secondary-foreground">{book.progress}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button size="sm" className="hidden md:inline-flex" onClick={() => navigate(`/editor/${book.id}`)}><PenLine />{t('进入写作')}</Button>
                  <Button size="sm" variant="outline" onClick={() => navigate(`/read/${book.id}`)}><BookOpen />{t('纸书阅读')}</Button>
                </div>
              </article>)}
            </div>
          ) : (
            <div data-bookshelf-view="cards" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {filteredBooks.map((book) => {
                const words = getBookWordCount(book);
                const mins = estimateReadingMinutes(words);
                const pct = parseProgress(book.progress);

                return (
                  <article
                    key={book.id}
                    className="group relative flex gap-5 rounded-2xl border border-border/85 bg-card/90 p-5 shadow-sm transition-all duration-300 hover:border-primary/35 hover:shadow-md"
                  >
                    <div
                      className="cursor-pointer"
                      onClick={() => navigate(`/read/${book.id}`)}
                    >
                      <BookCoverThumb book={book} />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="truncate font-serif text-xl font-semibold text-foreground transition-colors group-hover:text-primary">
                              {book.title}
                            </h3>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {book.author} · {t("book.updated", { date: book.lastEdited })}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                            {book.progress}
                          </span>
                        </div>

                        <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                          {book.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <FileText className="h-3.5 w-3.5" />
                            {t("book.stats", { chapters: book.chapters.length, characters: words.toLocaleString() })}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {t("book.readingTime", { minutes: mins })}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-3 pt-3">
                        <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-primary/80 transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="flex gap-2.5">
                          <Button
                            variant="default"
                            className="hidden flex-1 cursor-pointer rounded-lg border border-primary/20 shadow-sm transition-[background-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.98] active:shadow-none motion-reduce:transform-none motion-reduce:transition-none md:inline-flex"
                            onClick={() => navigate(`/editor/${book.id}`)}
                          >
                            <PenLine className="h-3.5 w-3.5" />
                            {t("进入写作")}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 rounded-lg bg-background/60"
                            onClick={() => navigate(`/read/${book.id}`)}
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            {t("纸书阅读")}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {showCreateModal && (
        <Dialog labelledBy="create-book-title" describedBy="create-book-description" onClose={() => setShowCreateModal(false)} className="max-w-xl">
          <form onSubmit={handleCreateBook} className="flex max-h-[calc(100dvh-2rem)] flex-col">
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-5">
              <div>
                <h2 id="create-book-title" className="text-xl font-semibold tracking-tight">{t('新建作品手稿')}</h2>
                <p id="create-book-description" className="mt-1 text-sm text-muted-foreground">{t('create.description')}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <LanguageSwitch />
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShowCreateModal(false)} aria-label={t('关闭弹窗')}><X /></Button>
              </div>
            </header>
            <div className="space-y-5 overflow-y-auto px-6 py-5">
              <div className="space-y-2">
                <label htmlFor="book-title" className="text-sm font-medium">{t('作品书名 *')}</label>
                <input id="book-title" required data-dialog-autofocus maxLength={300} value={title} onChange={event => setTitle(event.target.value)} placeholder={t('例如：山海来信')}
                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus:border-ring focus:ring-2 focus:ring-ring/20" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="book-subtitle" className="text-sm font-medium">{t('副标题（选填）')}</label>
                  <input id="book-subtitle" maxLength={300} value={subtitle} onChange={event => setSubtitle(event.target.value)} placeholder={t('例如：南方雨季手记')}
                    className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus:border-ring focus:ring-2 focus:ring-ring/20" />
                </div>
                <div className="space-y-2">
                  <label htmlFor="book-author" className="text-sm font-medium">{t('作者署名')}</label>
                  <input id="book-author" maxLength={200} value={author ?? t('匿名作者')} onChange={event => setAuthor(event.target.value)} placeholder={t('笔名')}
                    className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus:border-ring focus:ring-2 focus:ring-ring/20" />
                </div>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{t('装帧布面色系')}</legend>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {COVER_KEYS.map(key => {
                    const theme = COVER_THEMES[key]; const selected = coverStyle === key;
                    return <button key={key} type="button" aria-pressed={selected} onClick={() => setCoverStyle(key)}
                      className={`relative flex min-h-16 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border p-2 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${selected ? 'border-primary bg-secondary text-foreground' : 'border-border text-muted-foreground hover:bg-accent'}`}>
                      <span aria-hidden="true" className={`h-5 w-8 rounded-sm bg-gradient-to-br ${theme.bg}`} />
                      {t(theme.name as MessageKey)}
                      {selected && <Check aria-hidden="true" className="absolute right-1.5 top-1.5 h-3 w-3" />}
                    </button>;
                  })}
                </div>
              </fieldset>
              <div className="space-y-2">
                <label htmlFor="book-description" className="text-sm font-medium">{t('故事导语')}</label>
                <textarea id="book-description" rows={3} maxLength={10000} value={description} onChange={event => setDescription(event.target.value)} placeholder={t('简短写下这部作品的灵感、基调或核心悬念…')}
                  className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-base leading-relaxed outline-none focus:border-ring focus:ring-2 focus:ring-ring/20" />
              </div>
            </div>
            <footer className="flex shrink-0 justify-end gap-3 border-t border-border bg-muted/30 px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>{t('取消')}</Button>
              <Button type="submit" disabled={!title.trim()}>{t('创建并开始写作')}</Button>
            </footer>
          </form>
        </Dialog>
      )}
    </div>
  );
};
