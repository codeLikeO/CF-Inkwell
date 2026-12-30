import { errorMessage, type ErrorCode } from "../shared/errors";

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_USERNAME: string;
  ADMIN_PASSWORD: string;
  SESSION_SECRET: string;
}

const encoder = new TextEncoder();
const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map(n => n.toString(16).padStart(2, '0')).join('');
const digest = async (text: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
const now = () => Math.floor(Date.now() / 1000);
const sessionDuration = 7 * 24 * 3600;
const json = (data: unknown, status = 200, headers: HeadersInit = {}) => Response.json(data, { status, headers });
const cookieName = (url: URL) => url.protocol === 'https:' ? '__Host-cf-inkwell' : 'cf-inkwell-local';
const cookie = (url: URL, token: string, age: number) => `${cookieName(url)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${url.protocol === 'https:' ? '; Secure' : ''}`;
const tokenFrom = (request: Request, url: URL) => request.headers.get('Cookie')?.split(';').map(p => p.trim()).find(p => p.startsWith(`${cookieName(url)}=`))?.split('=')[1] || '';

const LOGIN_WINDOW = 900;
const LOGIN_IP_LIMIT = 10;
const LOGIN_GLOBAL_LIMIT = 300;

const MAX_CHAPTER_BYTES = 256 * 1024;
const MAX_SNAPSHOT_BYTES = 256 * 1024;
const MAX_SNAPSHOT_TOTAL = 1024 * 1024;
const MAX_SNAPSHOTS = 20;
const MAX_BOOK_BYTES = 20 * 1024 * 1024;
const MAX_META_BODY = 64 * 1024;
const MAX_CHAPTER_BODY = 1024 * 1024;
const MAX_SNAPSHOT_BODY = 1024 * 1024;
const MAX_CREATE_BODY = 2 * 1024 * 1024;
// 创建请求保持单事务 batch；50 章足以覆盖正常建书，批量导入走逐章接口。
const MAX_CREATE_CHAPTERS = 50;
const COVER_STYLES = new Set(['ink', 'forest', 'burgundy', 'indigo', 'ochre']);
const CHAPTER_STATUSES = new Set(['draft', 'revising', 'final']);

class HTTPError extends Error {
  constructor(public status: number, public code: ErrorCode, public headers: HeadersInit = {}) { super(code); }
}

async function readJSON(request: Request, limit: number): Promise<any> {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new HTTPError(415, 'JSON_REQUIRED');
  const reader = request.body?.getReader();
  if (!reader) throw new HTTPError(400, 'EMPTY_REQUEST');
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const result = await reader.read();
    if (result.done) break;
    size += result.value.length;
    if (size > limit) { await reader.cancel(); throw new HTTPError(413, 'REQUEST_TOO_LARGE'); }
    chunks.push(result.value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new HTTPError(400, 'INVALID_JSON'); }
}

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const byteSize = (text: string) => encoder.encode(text).length;
const countWords = (text: string) => text.replace(/\s+/g, '').length;
const pad = (n: number) => String(n).padStart(2, '0');
function formatTime(epoch: number) {
  const d = new Date(epoch * 1000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
function progressOf(wordCount: number, targetWords: number | null) {
  const target = targetWords && targetWords > 0 ? targetWords : 25000;
  return `${Math.min(100, Math.max(1, Math.round((wordCount / target) * 100)))}%`;
}

interface BookMeta {
  title: string;
  subtitle: string;
  author: string;
  genre: string | null;
  description: string;
  coverStyle: string;
  targetWords: number | null;
}

function readBookMeta(body: any): BookMeta {
  if (!body || typeof body !== 'object') throw new HTTPError(400, 'INVALID_BOOK');
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 300) throw new HTTPError(400, 'INVALID_BOOK');
  const subtitle = body.subtitle === undefined ? '' : body.subtitle;
  if (!isText(subtitle, 300)) throw new HTTPError(400, 'INVALID_BOOK');
  const author = body.author === undefined ? '' : body.author;
  if (!isText(author, 200)) throw new HTTPError(400, 'INVALID_BOOK');
  const genre = body.genre === undefined || body.genre === null ? null : body.genre;
  if (genre !== null && !isText(genre, 200)) throw new HTTPError(400, 'INVALID_BOOK');
  const description = body.description === undefined ? '' : body.description;
  if (!isText(description, 10000)) throw new HTTPError(400, 'INVALID_BOOK');
  const coverStyle = body.coverStyle === undefined ? 'ink' : body.coverStyle;
  if (typeof coverStyle !== 'string' || !COVER_STYLES.has(coverStyle)) throw new HTTPError(400, 'INVALID_BOOK');
  const targetWords = body.targetWords === undefined || body.targetWords === null ? null : body.targetWords;
  if (targetWords !== null && (typeof targetWords !== 'number' || !Number.isFinite(targetWords) || targetWords < 1 || targetWords > 100000000)) throw new HTTPError(400, 'INVALID_BOOK');
  return { title, subtitle, author, genre, description, coverStyle, targetWords };
}

function readChapterPatch(body: any) {
  if (!body || typeof body !== 'object') throw new HTTPError(400, 'INVALID_CHAPTER');
  const patch: { title?: string; content?: string; status?: string } = {};
  if (body.title !== undefined) {
    if (!isText(body.title, 300) || !body.title.trim()) throw new HTTPError(400, 'INVALID_CHAPTER');
    patch.title = body.title;
  }
  if (body.content !== undefined) {
    if (typeof body.content !== 'string') throw new HTTPError(400, 'INVALID_CHAPTER');
    if (byteSize(body.content) > MAX_CHAPTER_BYTES) throw new HTTPError(413, 'CHAPTER_TOO_LARGE');
    patch.content = body.content;
  }
  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !CHAPTER_STATUSES.has(body.status)) throw new HTTPError(400, 'INVALID_CHAPTER');
    patch.status = body.status;
  }
  if (patch.title === undefined && patch.content === undefined && patch.status === undefined) throw new HTTPError(400, 'INVALID_CHAPTER');
  return patch;
}

function readSnapshot(body: any) {
  if (!body || typeof body !== 'object') throw new HTTPError(400, 'INVALID_SNAPSHOT');
  if (!isText(body.id, 200) || !body.id) throw new HTTPError(400, 'INVALID_SNAPSHOT');
  const label = body.label === undefined ? '' : body.label;
  const note = body.note === undefined ? '' : body.note;
  if (!isText(label, 300) || !isText(note, 1000)) throw new HTTPError(400, 'INVALID_SNAPSHOT');
  if (typeof body.content !== 'string') throw new HTTPError(400, 'INVALID_SNAPSHOT');
  if (byteSize(body.content) > MAX_SNAPSHOT_BYTES) throw new HTTPError(413, 'SNAPSHOT_TOO_LARGE');
  return { id: body.id, label, note, content: body.content };
}

// book_totals 由迁移里的触发器维护，避免每次保存都扫描全书的正文与快照。
async function bookBytes(db: D1Database, bookId: number) {
  const row = await db.prepare('SELECT bytes FROM book_totals WHERE book_id = ?').bind(bookId).first<{ bytes: number }>();
  return Number(row?.bytes ?? 0);
}

function parseId(value: string | undefined): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new HTTPError(404, 'NOT_FOUND');
  return id;
}

function cleanup(env: Env) {
  return env.DB.batch([
    env.DB.prepare('DELETE FROM login_attempts WHERE expires_at < ?').bind(now()),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()),
  ]);
}

async function getBooks(request: Request, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(`
    SELECT b.id, b.title, b.subtitle, b.author, b.genre, b.description,
           b.cover_style AS coverStyle, b.target_words AS targetWords, b.position,
           b.revision, b.updated_at AS updatedAt,
           COUNT(c.id) AS chapterCount, COALESCE(SUM(c.word_count), 0) AS wordCount
    FROM books b LEFT JOIN chapters c ON c.book_id = b.id
    GROUP BY b.id
    ORDER BY b.position, b.id
  `).all<any>();
  const books = results.map((row) => {
    const wordCount = Number(row.wordCount);
    return {
      ...row,
      targetWords: row.targetWords === null ? null : Number(row.targetWords),
      chapterCount: Number(row.chapterCount),
      wordCount,
      updatedAt: Number(row.updatedAt),
      progress: progressOf(wordCount, row.targetWords === null ? null : Number(row.targetWords)),
      lastEdited: formatTime(Number(row.updatedAt)).slice(0, 10),
    };
  });
  return json({ books });
}

async function getBook(env: Env, bookId: number): Promise<Response> {
  const db = env.DB;
  const book = await db.prepare(`SELECT id, title, subtitle, author, genre, description,
    cover_style AS coverStyle, target_words AS targetWords, position, revision,
    created_at AS createdAt, updated_at AS updatedAt FROM books WHERE id = ?`).bind(bookId).first<any>();
  if (!book) throw new HTTPError(404, 'NOT_FOUND');
  const [chapterRows, snapshotRows] = await Promise.all([
    db.prepare(`SELECT id, position, title, content, status, word_count AS wordCount, revision, updated_at AS updatedAt
      FROM chapters WHERE book_id = ? ORDER BY position, id`).bind(bookId).all<any>(),
    db.prepare(`SELECT id, chapter_id AS chapterId, label, note, content, created_at AS createdAt
      FROM chapter_snapshots WHERE book_id = ? ORDER BY created_at DESC, rowid DESC`).bind(bookId).all<any>(),
  ]);
  const revisions = new Map<number, any[]>();
  for (const row of snapshotRows.results) {
    const chapterId = Number(row.chapterId);
    const list = revisions.get(chapterId) ?? [];
    list.push({ id: row.id, label: row.label, timestamp: formatTime(Number(row.createdAt)), note: row.note, content: row.content });
    revisions.set(chapterId, list);
  }
  const chapters = chapterRows.results.map((row) => ({
    ...row,
    wordCount: Number(row.wordCount),
    updatedAt: formatTime(Number(row.updatedAt)),
    revisions: revisions.get(Number(row.id)) ?? [],
  }));
  const wordCount = chapters.reduce((sum, chapter) => sum + Number(chapter.wordCount), 0);
  return json({
    ...book,
    updatedAt: Number(book.updatedAt),
    chapterCount: chapters.length,
    wordCount,
    progress: progressOf(wordCount, book.targetWords === null ? null : Number(book.targetWords)),
    lastEdited: formatTime(Number(book.updatedAt)).slice(0, 10),
    chapters,
  });
}

async function createBook(request: Request, env: Env): Promise<Response> {
  const body = await readJSON(request, MAX_CREATE_BODY);
  const meta = readBookMeta(body);
  const chapters = body?.chapters;
  if (!Array.isArray(chapters) || chapters.length < 1 || chapters.length > MAX_CREATE_CHAPTERS) throw new HTTPError(400, 'INVALID_BOOK');
  const seen = new Set<number>();
  let totalBytes = 0;
  const rows = chapters.map((chapter: any) => {
    if (!chapter || typeof chapter !== 'object') throw new HTTPError(400, 'INVALID_CHAPTER');
    const id = chapter.id;
    if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) throw new HTTPError(400, 'INVALID_CHAPTER');
    seen.add(id);
    if (!isText(chapter.title, 300) || !chapter.title.trim()) throw new HTTPError(400, 'INVALID_CHAPTER');
    if (typeof chapter.content !== 'string') throw new HTTPError(400, 'INVALID_CHAPTER');
    if (byteSize(chapter.content) > MAX_CHAPTER_BYTES) throw new HTTPError(413, 'CHAPTER_TOO_LARGE');
    totalBytes += byteSize(chapter.content);
    const status = chapter.status === undefined ? 'draft' : chapter.status;
    if (typeof status !== 'string' || !CHAPTER_STATUSES.has(status)) throw new HTTPError(400, 'INVALID_CHAPTER');
    return { id, title: chapter.title, content: chapter.content, status, words: countWords(chapter.content) };
  });
  if (totalBytes > MAX_BOOK_BYTES) throw new HTTPError(413, 'BOOK_TOO_LARGE');

  const requestedId = body.id === undefined ? null : body.id;
  if (requestedId !== null && (!Number.isSafeInteger(requestedId) || requestedId < 1)) throw new HTTPError(400, 'INVALID_BOOK');
  if (requestedId !== null) {
    const existing = await env.DB.prepare('SELECT id FROM books WHERE id = ?').bind(requestedId).first();
    if (existing) throw new HTTPError(409, 'CONFLICT');
  }
  const bookId = requestedId ?? Number((await env.DB.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS id FROM books').first<any>()).id);
  const timestamp = now();
  // 新书排在最前，与客户端书架顺序一致。
  const statements = [
    env.DB.prepare('UPDATE books SET position = position + 1'),
    env.DB.prepare(`INSERT INTO books
    (id, title, subtitle, author, genre, description, cover_style, target_words, position, revision, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`)
    .bind(bookId, meta.title, meta.subtitle, meta.author, meta.genre, meta.description, meta.coverStyle, meta.targetWords, timestamp, timestamp),
  ];
  rows.forEach((chapter: any, index: number) => {
    statements.push(env.DB.prepare(`INSERT INTO chapters
      (book_id, id, position, title, content, status, word_count, revision, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`)
      .bind(bookId, chapter.id, index, chapter.title, chapter.content, chapter.status, chapter.words, timestamp));
  });
  await env.DB.batch(statements);
  return json({ id: bookId, revision: 0, position: 0 }, 201);
}

async function updateBook(request: Request, env: Env, bookId: number): Promise<Response> {
  const body = await readJSON(request, MAX_META_BODY);
  const revision = body?.revision;
  if (!Number.isSafeInteger(revision) || revision < 0) throw new HTTPError(400, 'MISSING_REVISION');
  const meta = readBookMeta(body);
  const result = await env.DB.prepare(`UPDATE books SET title = ?, subtitle = ?, author = ?, genre = ?,
    description = ?, cover_style = ?, target_words = ?, revision = revision + 1, updated_at = ?
    WHERE id = ? AND revision = ?`)
    .bind(meta.title, meta.subtitle, meta.author, meta.genre, meta.description, meta.coverStyle, meta.targetWords, now(), bookId, revision).run();
  if (!result.meta.changes) {
    const exists = await env.DB.prepare('SELECT id FROM books WHERE id = ?').bind(bookId).first();
    throw new HTTPError(exists ? 409 : 404, exists ? 'CONFLICT' : 'NOT_FOUND');
  }
  return json({ revision: revision + 1 });
}

async function saveChapter(request: Request, env: Env, bookId: number, chapterId: number): Promise<Response> {
  const body = await readJSON(request, MAX_CHAPTER_BODY);
  const base = body?.revision;
  if (!Number.isSafeInteger(base) || base < 0) throw new HTTPError(400, 'MISSING_REVISION');
  const patch = readChapterPatch(body);
  const db = env.DB;
  const book = await db.prepare('SELECT id FROM books WHERE id = ?').bind(bookId).first();
  if (!book) throw new HTTPError(404, 'NOT_FOUND');
  const existing = await db.prepare(`SELECT title, content, status, word_count AS wordCount, revision,
    length(CAST(content AS BLOB)) AS contentBytes FROM chapters WHERE book_id = ? AND id = ?`).bind(bookId, chapterId).first<any>();
  const timestamp = now();

  if (existing) {
    if (Number(existing.revision) !== base) throw new HTTPError(409, 'CONFLICT');
    const title = patch.title ?? existing.title;
    const content = patch.content ?? existing.content;
    const status = patch.status ?? existing.status;
    const words = patch.content === undefined ? Number(existing.wordCount) : countWords(content);
    const delta = byteSize(content) - Number(existing.contentBytes);
    if (delta > 0 && (await bookBytes(db, bookId)) + delta > MAX_BOOK_BYTES) throw new HTTPError(413, 'BOOK_TOO_LARGE');
    const result = await db.prepare(`UPDATE chapters SET title = ?, content = ?, status = ?, word_count = ?,
      revision = revision + 1, updated_at = ? WHERE book_id = ? AND id = ? AND revision = ?`)
      .bind(title, content, status, words, timestamp, bookId, chapterId, base).run();
    if (!result.meta.changes) throw new HTTPError(409, 'CONFLICT');
    await db.prepare('UPDATE books SET updated_at = ? WHERE id = ?').bind(timestamp, bookId).run();
    return json({ revision: base + 1, updatedAt: formatTime(timestamp), wordCount: words });
  }

  if (base !== 0) throw new HTTPError(409, 'CONFLICT');
  const title = patch.title ?? '';
  if (!title.trim()) throw new HTTPError(400, 'INVALID_CHAPTER');
  const content = patch.content ?? '';
  const status = patch.status ?? 'draft';
  const words = countWords(content);
  if ((await bookBytes(db, bookId)) + byteSize(content) > MAX_BOOK_BYTES) throw new HTTPError(413, 'BOOK_TOO_LARGE');
  const position = Number((await db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS position FROM chapters WHERE book_id = ?').bind(bookId).first<any>()).position);
  try {
    await db.prepare(`INSERT INTO chapters (book_id, id, position, title, content, status, word_count, revision, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(bookId, chapterId, position, title, content, status, words, timestamp).run();
  } catch {
    throw new HTTPError(409, 'CONFLICT');
  }
  await db.prepare('UPDATE books SET updated_at = ? WHERE id = ?').bind(timestamp, bookId).run();
  return json({ revision: 0, updatedAt: formatTime(timestamp), wordCount: words });
}

async function addSnapshot(request: Request, env: Env, bookId: number, chapterId: number): Promise<Response> {
  const body = await readJSON(request, MAX_SNAPSHOT_BODY);
  const snapshot = readSnapshot(body);
  const db = env.DB;
  const chapter = await db.prepare('SELECT id FROM chapters WHERE book_id = ? AND id = ?').bind(bookId, chapterId).first();
  if (!chapter) throw new HTTPError(404, 'NOT_FOUND');
  if ((await bookBytes(db, bookId)) + byteSize(snapshot.content) > MAX_BOOK_BYTES) throw new HTTPError(413, 'BOOK_TOO_LARGE');
  const timestamp = now();
  try {
    await db.prepare('INSERT INTO chapter_snapshots (id, book_id, chapter_id, label, note, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(snapshot.id, bookId, chapterId, snapshot.label, snapshot.note, snapshot.content, timestamp).run();
  } catch {
    throw new HTTPError(409, 'CONFLICT');
  }
  const rows = await db.prepare(`SELECT id, length(CAST(content AS BLOB)) AS size FROM chapter_snapshots
    WHERE book_id = ? AND chapter_id = ? ORDER BY created_at DESC, rowid DESC`).bind(bookId, chapterId).all<any>();
  let keptBytes = 0;
  const remove: string[] = [];
  rows.results.forEach((row, index) => {
    keptBytes += Number(row.size);
    if (index >= MAX_SNAPSHOTS || keptBytes > MAX_SNAPSHOT_TOTAL) remove.push(String(row.id));
  });
  if (remove.length) await db.batch(remove.map((id) => db.prepare('DELETE FROM chapter_snapshots WHERE id = ?').bind(id)));
  await db.prepare('UPDATE books SET updated_at = ? WHERE id = ?').bind(timestamp, bookId).run();
  return json({ ok: true, pruned: remove });
}

async function routeBooks(request: Request, env: Env, url: URL): Promise<Response> {
  const segments = url.pathname.slice('/api/'.length).split('/').filter(Boolean);
  if (segments[0] !== 'books') throw new HTTPError(404, 'NOT_FOUND');

  if (segments.length === 1) {
    if (request.method === 'GET') return getBooks(request, env);
    if (request.method === 'POST') return createBook(request, env);
    throw new HTTPError(405, 'METHOD_NOT_ALLOWED');
  }

  const bookId = parseId(segments[1]);
  if (segments.length === 2) {
    if (request.method === 'GET') return getBook(env, bookId);
    if (request.method === 'PUT') return updateBook(request, env, bookId);
    if (request.method === 'DELETE') {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM chapter_snapshots WHERE book_id = ?').bind(bookId),
        env.DB.prepare('DELETE FROM chapters WHERE book_id = ?').bind(bookId),
        env.DB.prepare('DELETE FROM books WHERE id = ?').bind(bookId),
      ]);
      return json({ ok: true });
    }
    throw new HTTPError(405, 'METHOD_NOT_ALLOWED');
  }

  if (segments[2] !== 'chapters') throw new HTTPError(404, 'NOT_FOUND');
  const chapterId = parseId(segments[3]);
  if (segments.length === 4) {
    if (request.method === 'PUT') return saveChapter(request, env, bookId, chapterId);
    if (request.method === 'DELETE') {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM chapter_snapshots WHERE book_id = ? AND chapter_id = ?').bind(bookId, chapterId),
        env.DB.prepare('DELETE FROM chapters WHERE book_id = ? AND id = ?').bind(bookId, chapterId),
        env.DB.prepare('UPDATE books SET updated_at = ? WHERE id = ?').bind(now(), bookId),
      ]);
      return json({ ok: true });
    }
    throw new HTTPError(405, 'METHOD_NOT_ALLOWED');
  }

  if (segments.length === 5 && segments[4] === 'snapshots') {
    if (request.method === 'POST') return addSnapshot(request, env, bookId, chapterId);
    throw new HTTPError(405, 'METHOD_NOT_ALLOWED');
  }
  throw new HTTPError(404, 'NOT_FOUND');
}

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  if (!env.ADMIN_USERNAME || env.ADMIN_USERNAME.length > 200 || !env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 16 || env.ADMIN_PASSWORD.length > 1024 || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new HTTPError(503, 'NOT_CONFIGURED');
  }
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('Origin') !== url.origin) throw new HTTPError(403, 'ORIGIN_MISMATCH');
  const credentialVersion = await digest(JSON.stringify([env.ADMIN_USERNAME, env.ADMIN_PASSWORD, env.SESSION_SECRET]));

  if (url.pathname === '/api/login') {
    if (request.method !== 'POST') throw new HTTPError(405, 'METHOD_NOT_ALLOWED');
    const window = Math.floor(now() / LOGIN_WINDOW);
    const ipHash = await digest(`${env.SESSION_SECRET}:${request.headers.get('CF-Connecting-IP') || 'local'}`);
    const ipBucket = `${ipHash}:${window}`;
    const globalBucket = `global:${window}`;
    const counts = await env.DB.batch<any>([
      env.DB.prepare('SELECT attempts FROM login_attempts WHERE bucket = ?').bind(ipBucket),
      env.DB.prepare('SELECT attempts FROM login_attempts WHERE bucket = ?').bind(globalBucket),
      env.DB.prepare('SELECT last_ip_hash AS lastIpHash FROM login_state WHERE id = 1'),
    ]);
    const ipAttempts = Number(counts[0].results[0]?.attempts ?? 0);
    const globalAttempts = Number(counts[1].results[0]?.attempts ?? 0);
    const lastIpHash = String(counts[2].results[0]?.lastIpHash ?? '');
    const retryAfter = (window + 1) * LOGIN_WINDOW - now();
    if (ipAttempts >= LOGIN_IP_LIMIT) throw new HTTPError(429, 'RATE_LIMITED', { 'Retry-After': String(retryAfter) });
    // IP 由 Cloudflare 注入、无法伪造；最近一次成功登录的设备绕过全局桶，
    // 避免攻击者刷满全局计数把本人锁在门外，其他来源照常受限。
    if (globalAttempts >= LOGIN_GLOBAL_LIMIT && ipHash !== lastIpHash) throw new HTTPError(429, 'RATE_LIMITED', { 'Retry-After': String(retryAfter) });

    const body = await readJSON(request, 4096);
    if (typeof body?.username !== 'string' || typeof body?.password !== 'string' || body.username.length > 200 || body.password.length > 1024) throw new HTTPError(401, 'INVALID_CREDENTIALS');
    // 凭据仅保存在 Workers Secrets。使用 HMAC 的原生验签避免字符串早退比较。
    const key = await crypto.subtle.importKey('raw', encoder.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    const expected = await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify([env.ADMIN_USERNAME, env.ADMIN_PASSWORD])));
    const valid = await crypto.subtle.verify('HMAC', key, expected, encoder.encode(JSON.stringify([body.username, body.password])));
    if (!valid) {
      // 只有失败的尝试才计数，正常登录不会把账号锁死。
      await env.DB.batch([
        env.DB.prepare('INSERT INTO login_attempts VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1').bind(ipBucket, (window + 1) * LOGIN_WINDOW),
        env.DB.prepare('INSERT INTO login_attempts VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1').bind(globalBucket, (window + 1) * LOGIN_WINDOW),
      ]);
      ctx.waitUntil(cleanup(env));
      throw new HTTPError(401, 'INVALID_CREDENTIALS');
    }
    await env.DB.prepare('DELETE FROM login_attempts WHERE bucket = ?').bind(ipBucket).run();
    await env.DB.prepare('INSERT INTO login_state (id, last_ip_hash) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET last_ip_hash = excluded.last_ip_hash').bind(ipHash).run();
    ctx.waitUntil(cleanup(env));
    const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    await env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await digest(token), now() + sessionDuration, credentialVersion).run();
    return json({ username: env.ADMIN_USERNAME }, 200, { 'Set-Cookie': cookie(url, token, sessionDuration) });
  }

  const token = tokenFrom(request, url);
  const session = /^[a-f0-9]{64}$/.test(token)
    ? await env.DB.prepare('SELECT expires_at FROM sessions WHERE token_hash = ? AND expires_at > ? AND credential_version = ?').bind(await digest(token), now(), credentialVersion).first()
    : null;
  if (!session) throw new HTTPError(401, 'UNAUTHENTICATED');

  if (url.pathname === '/api/session') {
    if (request.method !== 'GET') throw new HTTPError(405, 'METHOD_NOT_ALLOWED');
    return json({ username: env.ADMIN_USERNAME });
  }
  if (url.pathname === '/api/logout') {
    if (request.method !== 'POST') throw new HTTPError(405, 'METHOD_NOT_ALLOWED');
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digest(token)).run();
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(url, '', 0) });
  }
  return routeBooks(request, env, url);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    let response: Response;
    try { response = await route(request, env, ctx); }
    catch (error) {
      const code = error instanceof HTTPError ? error.code : 'UNAVAILABLE';
      response = json({ code, error: errorMessage(code, request.headers.get('Accept-Language') || 'zh-CN') },
        error instanceof HTTPError ? error.status : 503, error instanceof HTTPError ? error.headers : {});
    }
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    if (new URL(request.url).pathname.startsWith('/api/')) headers.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, headers });
  },
};
