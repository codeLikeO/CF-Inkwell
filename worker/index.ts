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
function validateBooks(value: unknown): asserts value is Array<{ id: number; [key: string]: unknown }> {
  if (!Array.isArray(value) || value.length > 100) throw new HTTPError(400, 'INVALID_LIBRARY');
  const ids = new Set<number>();
  const text = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
  for (const b of value) {
    if (!b || !Number.isSafeInteger(b.id) || b.id < 1 || ids.has(b.id) || !text(b.title, 300) || !b.title.trim()
      || !text(b.author, 200) || !text(b.description, 10000) || !text(b.progress, 20) || !text(b.lastEdited, 100)
      || !Array.isArray(b.chapters) || !b.chapters.length || b.chapters.length > 1000
      || (b.coverStyle && !['ink', 'forest', 'burgundy', 'indigo', 'ochre'].includes(b.coverStyle))
      || (b.subtitle !== undefined && !text(b.subtitle, 300)) || (b.genre !== undefined && !text(b.genre, 200))
      || (b.targetWords !== undefined && (!Number.isFinite(b.targetWords) || b.targetWords < 1))) throw new HTTPError(400, 'INVALID_BOOK');
    ids.add(b.id);
    const chapterIds = new Set<number>();
    for (const ch of b.chapters) {
      if (!ch || !Number.isSafeInteger(ch.id) || ch.id < 1 || chapterIds.has(ch.id) || !text(ch.title, 300) || !text(ch.content, 1000000)
        || (ch.status && !['draft', 'revising', 'final'].includes(ch.status))
        || (ch.revisions !== undefined && (!Array.isArray(ch.revisions) || ch.revisions.length > 20))) throw new HTTPError(400, 'INVALID_CHAPTER');
      chapterIds.add(ch.id);
      for (const r of ch.revisions || []) {
        if (!r || !text(r.id, 200) || !text(r.label, 300) || !text(r.timestamp, 100) || !text(r.note, 1000) || !text(r.content, 1000000)) throw new HTTPError(400, 'INVALID_SNAPSHOT');
      }
    }
    if (encoder.encode(JSON.stringify(b)).length > 1500000) throw new HTTPError(413, 'BOOK_TOO_LARGE');
  }
}
async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  if (!env.ADMIN_USERNAME || env.ADMIN_USERNAME.length > 200 || !env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 16 || env.ADMIN_PASSWORD.length > 1024 || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new HTTPError(503, 'NOT_CONFIGURED');
  }
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('Origin') !== url.origin) throw new HTTPError(403, 'ORIGIN_MISMATCH');
  const credentialVersion = await digest(JSON.stringify([env.ADMIN_USERNAME, env.ADMIN_PASSWORD, env.SESSION_SECRET]));
  if (url.pathname === '/api/login' && request.method === 'POST') {
    const body = await readJSON(request, 4096);
    if (typeof body?.username !== 'string' || typeof body?.password !== 'string' || body.username.length > 200 || body.password.length > 1024) throw new HTTPError(401, 'INVALID_CREDENTIALS');
    const window = Math.floor(now() / 900);
    const ipHash = await digest(`${env.SESSION_SECRET}:${request.headers.get('CF-Connecting-IP') || 'local'}`);
    const counts = await env.DB.batch<{ attempts: number }>([
      env.DB.prepare('INSERT INTO login_attempts VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1 RETURNING attempts').bind(`${ipHash}:${window}`, (window + 1) * 900),
      env.DB.prepare('INSERT INTO login_attempts VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1 RETURNING attempts').bind(`global:${window}`, (window + 1) * 900),
    ]);
    ctx.waitUntil(env.DB.batch([
      env.DB.prepare('DELETE FROM login_attempts WHERE expires_at < ?').bind(now()),
      env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()),
    ]));
    if (Number(counts[0].results[0].attempts) > 10 || Number(counts[1].results[0].attempts) > 100) throw new HTTPError(429, 'RATE_LIMITED', { 'Retry-After': String((window + 1) * 900 - now()) });
    // 凭据仅保存在 Workers Secrets。使用 HMAC 的原生验签避免字符串早退比较。
    const key = await crypto.subtle.importKey('raw', encoder.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    const expected = await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify([env.ADMIN_USERNAME, env.ADMIN_PASSWORD])));
    const valid = await crypto.subtle.verify('HMAC', key, expected, encoder.encode(JSON.stringify([body.username, body.password])));
    if (!valid) throw new HTTPError(401, 'INVALID_CREDENTIALS');
    const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    await env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await digest(token), now() + sessionDuration, credentialVersion).run();
    return json({ username: env.ADMIN_USERNAME }, 200, { 'Set-Cookie': cookie(url, token, sessionDuration) });
  }
  const token = tokenFrom(request, url);
  const session = /^[a-f0-9]{64}$/.test(token) ? await env.DB.prepare('SELECT expires_at FROM sessions WHERE token_hash = ? AND expires_at > ? AND credential_version = ?').bind(await digest(token), now(), credentialVersion).first() : null;
  if (!session) throw new HTTPError(401, 'UNAUTHENTICATED');
  if (url.pathname === '/api/session' && request.method === 'GET') return json({ username: env.ADMIN_USERNAME });
  if (url.pathname === '/api/logout' && request.method === 'POST') {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digest(token)).run();
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(url, '', 0) });
  }
  if (url.pathname === '/api/library' && request.method === 'GET') {
    const result = await env.DB.batch<{ revision: number; data: string }>([
      env.DB.prepare('SELECT revision FROM library_meta WHERE id = 1'),
      env.DB.prepare('SELECT data FROM books ORDER BY position'),
    ]);
    return json({ revision: result[0].results[0].revision, books: result[1].results.map(row => JSON.parse(String(row.data))) });
  }
  if (url.pathname === '/api/library' && request.method === 'PUT') {
    const body = await readJSON(request, 8000000);
    if (!Number.isSafeInteger(body?.revision) || body.revision < 0) throw new HTTPError(400, 'MISSING_REVISION');
    validateBooks(body.books);
    const writeToken = crypto.randomUUID();
    const statements = [env.DB.prepare('UPDATE library_meta SET revision = revision + 1, write_token = ? WHERE id = 1 AND revision = ?').bind(writeToken, body.revision)];
    for (let i = 0; i < body.books.length; i++) {
      const b = body.books[i];
      statements.push(env.DB.prepare('INSERT INTO books (id, position, data) SELECT ?, ?, ? WHERE (SELECT write_token FROM library_meta WHERE id = 1) = ? ON CONFLICT(id) DO UPDATE SET position = excluded.position, data = excluded.data WHERE books.data <> excluded.data OR books.position <> excluded.position').bind(b.id, i, JSON.stringify(b), writeToken));
    }
    statements.push(env.DB.prepare('DELETE FROM books WHERE id NOT IN (SELECT value FROM json_each(?)) AND (SELECT write_token FROM library_meta WHERE id = 1) = ?').bind(JSON.stringify(body.books.map((b: { id: number }) => b.id)), writeToken));
    const results = await env.DB.batch(statements);
    if (!results[0].meta.changes) throw new HTTPError(409, 'CONFLICT');
    return json({ revision: body.revision + 1 });
  }
  throw new HTTPError(404, 'NOT_FOUND');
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
