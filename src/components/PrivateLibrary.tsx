import { Dialog } from "@/components/Dialog";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { t, useI18n } from "@/lib/i18n";
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Feather, LockKeyhole, LogOut, Moon, Sun, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiError, errorText, api, clearCloudLibrary, cloudMode, cloudSnapshot, exportDrafts, flushCloud, hasPendingCloud, loadCloudLibrary, subscribeCloud } from '@/lib/cloud';
import { loadThemePreference, saveThemePreference } from '@/lib/storage';

export function PrivateLibrary({ children }: { children: React.ReactNode }) {
  useI18n();
  const [ready, setReady] = useState(!cloudMode);
  const [checking, setChecking] = useState(cloudMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [showLogin, setShowLogin] = useState(true);
  const [dark, setDark] = useState(loadThemePreference);
  const sync = useSyncExternalStore(subscribeCloud, cloudSnapshot);
  useEffect(() => {
    if (!cloudMode) return;
    document.documentElement.classList.toggle('dark', loadThemePreference());
    let active = true;
    api('session').then(() => loadCloudLibrary()).then(() => { if (active) setReady(true); })
      .catch((e: Error) => { if (active && !(e instanceof ApiError && e.code === 'UNAUTHENTICATED')) setError(e); })
      .finally(() => { if (active) setChecking(false); });
    const leave = (event: BeforeUnloadEvent) => { if (hasPendingCloud()) { event.preventDefault(); event.returnValue = ''; } };
    const hide = () => { if (document.visibilityState === 'hidden') void flushCloud(); };
    window.addEventListener('beforeunload', leave);
    document.addEventListener('visibilitychange', hide);
    return () => { active = false; window.removeEventListener('beforeunload', leave); document.removeEventListener('visibilitychange', hide); };
  }, []);
  if (!cloudMode) return <>{children}</>;
  const logout = async () => {
    setBusy(true);
    try {
      await flushCloud();
      if (hasPendingCloud()) return;
      await api('logout', { method: 'POST' });
      clearCloudLibrary(); setPassword(''); setError(null); setDark(loadThemePreference()); setShowLogin(true); setReady(false);
    } catch (e) { setError(e as Error); }
    finally { setBusy(false); }
  };
  if (ready) return <>
    {children}
    {sync.state === 'error' && <div role="alert" className="fixed bottom-12 left-1/2 z-[90] flex max-w-[90vw] -translate-x-1/2 flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-card p-4 text-sm shadow-xl">
      <p className="max-w-md text-destructive">{t('cloud.unsaved', { message: errorText(sync.error) })}</p>
      <Button size="sm" variant="outline" onClick={exportDrafts}>{t("下载当前稿件")}</Button>
      <Button size="sm" onClick={() => void flushCloud()}>{t("重试保存")}</Button>
    </div>}
    {error && <div role="alert" className="fixed bottom-12 right-4 z-[90] rounded-lg border border-destructive bg-card p-3 text-destructive">{errorText(error)}</div>}
    <Button className="fixed bottom-3 right-3 z-[80] h-8 rounded-full border border-border bg-card/95 text-xs shadow-md" variant="outline" onClick={() => void logout()} disabled={busy} title={t("保存后退出登录")}><LogOut className="h-3.5 w-3.5" />{t("退出")}</Button>
  </>;
  const themeSwitch = <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={t('切换登录页主题')} onClick={() => {
    const next = !dark; setDark(next); saveThemePreference(next); document.documentElement.classList.toggle('dark', next);
  }}>{dark ? <Sun /> : <Moon />}</Button>;
  return <main className="flex min-h-[100dvh] flex-col bg-background text-foreground">
    <header className="flex h-16 items-center justify-between border-b border-border px-6">
      <div className="flex items-center gap-2.5"><Feather className="h-5 w-5" /><span className="font-display text-lg font-semibold">CF-Inkwell</span></div>
      <div className="flex items-center gap-2"><LanguageSwitch />{themeSwitch}<Button variant="outline" size="sm" onClick={() => setShowLogin(true)}>{t('进入书房')}</Button></div>
    </header>
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <LockKeyhole aria-hidden="true" className="h-8 w-8 text-muted-foreground" />
      <h1 className="font-display text-3xl font-semibold">CF-Inkwell</h1>
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{t('你的私人书房。登录后，继续写下故事。')}</p>
      <Button onClick={() => setShowLogin(true)}><LockKeyhole />{t('进入书房')}</Button>
    </div>
    {showLogin && <Dialog labelledBy="login-title" describedBy="login-description" className="max-w-sm" onClose={() => { if (!busy) { setShowLogin(false); setPassword(''); } }}>
      <form className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:p-8" onSubmit={async event => {
        event.preventDefault(); setBusy(true); setError(null);
        try { await api('login', { method: 'POST', body: JSON.stringify({ username, password }) }); await loadCloudLibrary(); setPassword(''); setReady(true); }
        catch (e) { setError(e as Error); }
        finally { setBusy(false); }
      }}>
        <div className="mb-6 flex items-center justify-between">
          <Feather aria-hidden="true" className="h-6 w-6 text-primary" />
          <div className="flex items-center gap-1"><LanguageSwitch />{themeSwitch}<Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={busy} aria-label={t('login.close')} onClick={() => { setShowLogin(false); setPassword(''); }}><X /></Button></div>
        </div>
        <h2 id="login-title" className="text-xl font-semibold tracking-tight">{t('login.title')}</h2>
        <p id="login-description" className="mb-6 mt-1 text-sm text-muted-foreground">{t('你的私人书房。登录后，继续写下故事。')}</p>
        {checking ? <p role="status" className="text-sm text-muted-foreground">{t('正在连接书房…')}</p> : <div className="space-y-4">
          <label className="block space-y-2 text-sm"><span>{t('账号')}</span><input required autoFocus maxLength={200} autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus:border-ring focus:ring-2 focus:ring-ring/20" /></label>
          <label className="block space-y-2 text-sm"><span>{t('密码')}</span><input required maxLength={1024} type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus:border-ring focus:ring-2 focus:ring-ring/20" /></label>
          {error && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">{errorText(error)}</p>}
          <Button type="submit" disabled={busy} className="h-11 w-full"><LockKeyhole className="h-4 w-4" />{busy ? t('正在登录…') : t('进入书房')}</Button>
        </div>}
        <p className="mt-6 text-center text-xs text-muted-foreground">{t('仅限本人访问 · 不开放注册')}</p>
      </form>
    </Dialog>}
  </main>;
}
