import { getLocale } from './i18n';
import { errorMessage, isErrorCode, type ErrorCode } from '../../shared/errors';

export class ApiError extends Error {
  constructor(public code: ErrorCode, public status = 0) { super(code); }
}
export function errorText(error: Error | null): string {
  return error ? errorMessage(error instanceof ApiError ? error.code : 'UNAVAILABLE', getLocale()) : '';
}
import type { Book } from '@/data/demo';

// Vite 开发模式保留本地书房；所有生产构建默认强制走登录和云端 API。
// 构建时设置 VITE_STORAGE_MODE=local 可生成保持本地书房的静态预览包。
export const cloudMode = import.meta.env.VITE_STORAGE_MODE
  ? import.meta.env.VITE_STORAGE_MODE === 'cloud'
  : import.meta.env.PROD;
let books: Book[] = [];
let revision = 0;
let dirty = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let inFlight: Promise<void> | undefined;
let snapshot = { state: 'saved' as 'saved' | 'saving' | 'error', error: null as Error | null };
const listeners = new Set<() => void>();
const emit = (state: typeof snapshot.state, error: Error | null = null) => { snapshot = { state, error }; listeners.forEach(fn => fn()); };
export const subscribeCloud = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const cloudSnapshot = () => snapshot;
export const cloudBooks = () => books;
export const hasPendingCloud = () => dirty || Boolean(inFlight);

export async function api(path: string, init: RequestInit = {}) {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, { ...init, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'Accept-Language': getLocale(), ...init.headers } });
  } catch { throw new ApiError('NETWORK'); }
  const data = await response.json().catch(() => { throw new ApiError('UNAVAILABLE', response.status); });
  if (!response.ok) throw new ApiError(isErrorCode(data.code) ? data.code : 'UNAVAILABLE', response.status);
  return data;
}
export async function loadCloudLibrary() {
  const data = await api('library');
  books = data.books;
  revision = data.revision;
  dirty = false;
  emit('saved');
}
export function saveCloudLibrary(next: Book[]) {
  books = next;
  dirty = true;
  emit('saving');
  clearTimeout(timer);
  timer = setTimeout(() => { void flushCloud(); }, 650);
}
export async function flushCloud(): Promise<void> {
  clearTimeout(timer);
  if (inFlight) return inFlight;
  if (!dirty) return;
  inFlight = (async () => {
    while (dirty) {
      const savedBooks = books;
      dirty = false;
      emit('saving');
      try {
        const data = await api('library', { method: 'PUT', body: JSON.stringify({ books: savedBooks, revision }) });
        revision = data.revision;
      } catch (error) {
        dirty = true;
        emit('error', error instanceof Error ? error : new ApiError('SAVE_FAILED'));
        return;
      }
    }
    emit('saved');
  })();
  try { await inFlight; } finally { inFlight = undefined; }
}
export function exportDrafts() {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'CF-Inkwell', books }, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `cf-inkwell-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  URL.revokeObjectURL(url);
}
export function clearCloudLibrary() { clearTimeout(timer); books = []; revision = 0; dirty = false; emit('saved'); }
