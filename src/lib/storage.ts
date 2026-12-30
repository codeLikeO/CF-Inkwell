import { t } from "./i18n";
import { cloudMode, cloudBooks, saveCloudLibrary } from "./cloud";
import { Book, BookCoverStyle, Chapter, ChapterStatus, RevisionSnapshot, demoBooks } from "@/data/demo";

const STORAGE_KEY = "cf-inkwell:books:v1";
const READER_PREFS_KEY = "cf-inkwell:reader-prefs:v1";

export type ReaderPaperTheme = "parchment" | "ivory" | "sage" | "midnight";

export interface ReaderPreferences {
  paperTheme: ReaderPaperTheme;
  dualView: boolean;
  fontScale: number; // 0.9 | 1 | 1.1
  soundEnabled: boolean;
  curlHintShown: boolean;
}

export const DEFAULT_READER_PREFS: ReaderPreferences = {
  paperTheme: "parchment",
  dualView: true,
  fontScale: 1,
  soundEnabled: true,
  curlHintShown: true,
};

export function countChineseWords(text: string): number {
  const cleaned = text.replace(/\s+/g, "");
  return cleaned.length;
}

export function getBookWordCount(book: Book): number {
  return book.chapters.reduce((sum, ch) => sum + countChineseWords(ch.content), 0);
}

// 云端懒加载模式下，未打开过的书只有服务器统计的数字，没有章节正文。
export function bookWordCount(book: Book): number {
  return typeof book.wordCount === "number" ? book.wordCount : getBookWordCount(book);
}

export function bookChapterCount(book: Book): number {
  return typeof book.chapterCount === "number" ? book.chapterCount : book.chapters.length;
}

export function estimateReadingMinutes(wordCount: number): number {
  return Math.max(1, Math.ceil(wordCount / 380));
}

export function formatToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatTimeStamp(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${formatToday()} ${hh}:${mm}`;
}

export function loadBooks(): Book[] {
  if (cloudMode) return cloudBooks();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return demoBooks;
    const parsed = JSON.parse(raw) as Book[];
    if (!Array.isArray(parsed) || parsed.length === 0) return demoBooks;
    return parsed;
  } catch {
    return demoBooks;
  }
}

export function saveBooks(books: Book[]): void {
  if (cloudMode) { saveCloudLibrary(books); return; }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  } catch {
    // 忽略超出配额等异常
  }
}

export function getBookById(id: number): Book | undefined {
  const books = loadBooks();
  return books.find((b) => b.id === id) || books[0];
}

export function createNewBook(input: {
  title: string;
  subtitle?: string;
  author: string;
  description: string;
  coverStyle: BookCoverStyle;
}): Book {
  const books = loadBooks();
  const nextId = books.reduce((max, b) => Math.max(max, b.id), 0) + 1;
  const firstChapter: Chapter = {
    id: 1,
    title: t("第一章：序幕"),
    status: "draft",
    updatedAt: t("刚刚"),
    content: t("提笔写下第一行字，故事便有了呼吸。\n\n在这里开始你的章节正文……"),
    revisions: [],
  };
  const newBook: Book = {
    id: nextId,
    title: input.title.trim() || t("未命名手稿"),
    subtitle: input.subtitle?.trim() || t("初稿手记"),
    author: input.author.trim() || t("匿名作者"),
    description: input.description.trim() || t("落笔于纸墨之间，静待故事展开。"),
    progress: "1%",
    targetWords: 20000,
    lastEdited: formatToday(),
    coverStyle: input.coverStyle,
    chapters: [firstChapter],
    wordCount: countChineseWords(firstChapter.content),
    chapterCount: 1,
  };
  saveBooks([newBook, ...books]);
  return newBook;
}

export function updateChapterContent(
  bookId: number,
  chapterId: number,
  patch: Partial<Pick<Chapter, "title" | "content" | "status">>
): Book | undefined {
  const books = loadBooks();
  let updatedBook: Book | undefined;
  const next = books.map((book) => {
    if (book.id !== bookId) return book;
    const chapters = book.chapters.map((ch) => {
      if (ch.id !== chapterId) return ch;
      return {
        ...ch,
        ...patch,
        updatedAt: t("刚刚保存"),
      };
    });
    const totalWords = chapters.reduce((s, c) => s + countChineseWords(c.content), 0);
    const target = book.targetWords || 25000;
    const pct = Math.min(100, Math.max(1, Math.round((totalWords / target) * 100)));
    updatedBook = {
      ...book,
      chapters,
      lastEdited: formatToday(),
      progress: `${pct}%`,
      wordCount: totalWords,
    };
    return updatedBook;
  });
  saveBooks(next);
  return updatedBook;
}

export function addChapterToBook(bookId: number, title?: string): { book: Book; chapter: Chapter } | null {
  const books = loadBooks();
  let result: { book: Book; chapter: Chapter } | null = null;
  const next = books.map((book) => {
    if (book.id !== bookId) return book;
    const nextChapterId = book.chapters.reduce((max, c) => Math.max(max, c.id), 0) + 1;
    const newChapter: Chapter = {
      id: nextChapterId,
      title: title?.trim() || t("new.chapter", { number: nextChapterId }),
      status: "draft" as ChapterStatus,
      updatedAt: t("刚刚"),
      content: "",
      revisions: [],
    };
    const updated: Book = {
      ...book,
      lastEdited: formatToday(),
      chapters: [...book.chapters, newChapter],
      chapterCount: book.chapters.length + 1,
      wordCount: bookWordCount(book),
    };
    result = { book: updated, chapter: newChapter };
    return updated;
  });
  saveBooks(next);
  return result;
}

export function saveChapterSnapshot(
  bookId: number,
  chapterId: number,
  content: string,
  note = t("手动留存稿件快照")
): Book | undefined {
  const books = loadBooks();
  let updatedBook: Book | undefined;
  const snap: RevisionSnapshot = {
    id: `snap-${Date.now()}`,
    label: t("new.snapshot", { time: formatTimeStamp().slice(11) }),
    timestamp: formatTimeStamp(),
    note,
    content,
  };
  const next = books.map((book) => {
    if (book.id !== bookId) return book;
    const chapters = book.chapters.map((ch) => {
      if (ch.id !== chapterId) return ch;
      const existing = ch.revisions || [];
      return {
        ...ch,
        revisions: [snap, ...existing].slice(0, 20),
      };
    });
    updatedBook = { ...book, chapters };
    return updatedBook;
  });
  saveBooks(next);
  return updatedBook;
}

export function loadReaderPrefs(): ReaderPreferences {
  try {
    const raw = localStorage.getItem(READER_PREFS_KEY);
    if (!raw) return DEFAULT_READER_PREFS;
    return { ...DEFAULT_READER_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_READER_PREFS;
  }
}

export function saveReaderPrefs(prefs: ReaderPreferences): void {
  try {
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
