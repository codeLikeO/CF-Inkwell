import { LanguageSwitch } from "@/components/LanguageSwitch";
import { ThemeToggle } from "@/components/ThemeToggle";
import { t, useI18n } from "@/lib/i18n";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Feather, LockKeyhole, LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  errorText,
  api,
  clearCloudLibrary,
  cloudMode,
  cloudSnapshot,
  exportDrafts,
  flushCloud,
  hasPendingCloud,
  loadCloudLibrary,
  subscribeCloud,
} from "@/lib/cloud";

export function PrivateLibrary({ children }: { children: React.ReactNode }) {
  useI18n();
  const [ready, setReady] = useState(!cloudMode);
  const [checking, setChecking] = useState(cloudMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const sync = useSyncExternalStore(subscribeCloud, cloudSnapshot);

  useEffect(() => {
    if (!cloudMode) return;
    let active = true;
    api("session")
      .then(() => loadCloudLibrary())
      .then(() => { if (active) setReady(true); })
      .catch((caught: Error) => {
        if (active && !(caught instanceof ApiError && caught.code === "UNAUTHENTICATED")) setError(caught);
      })
      .finally(() => { if (active) setChecking(false); });
    const leave = (event: BeforeUnloadEvent) => {
      if (hasPendingCloud()) { event.preventDefault(); event.returnValue = ""; }
    };
    const hide = () => { if (document.visibilityState === "hidden") void flushCloud(); };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      active = false;
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);

  if (!cloudMode) return <>{children}</>;

  const logout = async () => {
    setBusy(true);
    try {
      await flushCloud();
      if (hasPendingCloud()) return;
      await api("logout", { method: "POST" });
      clearCloudLibrary();
      setPassword("");
      setError(null);
      setReady(false);
    } catch (caught) {
      setError(caught as Error);
    } finally {
      setBusy(false);
    }
  };

  if (ready) {
    return (
      <>
        {children}
        {sync.state === "error" && (
          <div role="alert" className="fixed bottom-4 left-1/2 z-[90] flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-wrap items-center gap-3 rounded-2xl border border-destructive/40 bg-card p-4 text-sm shadow-xl">
            <p className="min-w-0 flex-1 text-destructive">{t("cloud.unsaved", { message: errorText(sync.error) })}</p>
            <Button size="sm" variant="outline" onClick={exportDrafts}>{t("下载当前稿件")}</Button>
            <Button size="sm" onClick={() => void flushCloud()}>{t("重试保存")}</Button>
          </div>
        )}
        {error && <div role="alert" className="fixed bottom-4 right-4 z-[90] rounded-xl border border-destructive bg-card p-3 text-sm text-destructive shadow-lg">{errorText(error)}</div>}
        <Button className="fixed bottom-4 right-4 z-[80] min-h-11 rounded-xl border border-border bg-card text-sm shadow-md" variant="outline" onClick={() => void logout()} disabled={busy} title={t("保存后退出登录")}>
          <LogOut aria-hidden="true" />
          {t("退出")}
        </Button>
      </>
    );
  }

  const login = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("login", { method: "POST", body: JSON.stringify({ username, password }) });
      await loadCloudLibrary();
      setPassword("");
      setReady(true);
    } catch (caught) {
      setError(caught as Error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-background text-foreground">
      <header className="bg-background px-2 pt-2 sm:px-4">
        <nav className="mx-auto flex min-h-16 max-w-6xl items-center justify-between rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Feather aria-hidden="true" /></span>
            <span className="font-display text-[17px] font-semibold">CF-Inkwell</span>
          </div>
          <div className="flex items-center gap-1"><ThemeToggle /><LanguageSwitch /></div>
        </nav>
      </header>

      <div className="mx-auto grid min-h-[calc(100dvh-64px)] max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-20">
        <section className="hidden max-w-xl lg:block">
          <p className="inline-flex items-center gap-2 text-sm font-medium text-primary"><Feather aria-hidden="true" className="h-4 w-4" />{t("Personal Literary Desk")}</p>
          <h1 className="mt-4 font-display text-5xl font-semibold tracking-tight">{t("你的私人书房。登录后，继续写下故事。")}</h1>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{t("安静落笔，即时成书。在纸墨之间打磨每一个章节，并随时以手工翻页的方式审阅你的作品。")}</p>
          <div className="mt-8 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container)] p-4"><ShieldCheck aria-hidden="true" className="h-5 w-5 text-primary" /><p className="mt-3 font-medium">{t("仅限本人访问 · 不开放注册")}</p></div>
            <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container)] p-4"><LockKeyhole aria-hidden="true" className="h-5 w-5 text-primary" /><p className="mt-3 font-medium">{t("私人书房 · 云端存档")}</p></div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-md rounded-[28px] bg-[var(--md-sys-color-surface-container-low)] p-6 shadow-[var(--md-sys-elevation-level1)] sm:p-8">
          <div className="mb-7 flex items-start justify-between gap-4">
            <div><p className="text-sm font-medium text-primary">CF-Inkwell</p><h1 className="mt-2 text-2xl font-semibold tracking-tight">{t("login.title")}</h1><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("你的私人书房。登录后，继续写下故事。")}</p></div>
            <Feather aria-hidden="true" className="h-6 w-6 shrink-0 text-primary" />
          </div>
          {checking ? (
            <p role="status" className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">{t("正在连接书房…")}</p>
          ) : (
            <form className="space-y-5" onSubmit={login}>
              <label className="block space-y-2 text-sm font-medium" htmlFor="login-username"><span>{t("账号")}</span><input id="login-username" required autoFocus maxLength={200} autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="h-12 w-full rounded-xl border border-input bg-background px-4 text-base font-normal outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20" /></label>
              <label className="block space-y-2 text-sm font-medium" htmlFor="login-password"><span>{t("密码")}</span><input id="login-password" required maxLength={1024} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full rounded-xl border border-input bg-background px-4 text-base font-normal outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20" /></label>
              {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{errorText(error)}</p>}
              <Button type="submit" disabled={busy} className="h-12 w-full"><LockKeyhole aria-hidden="true" />{busy ? t("正在登录…") : t("进入书房")}</Button>
              <p className="text-center text-sm text-muted-foreground">{t("仅限本人访问 · 不开放注册")}</p>
            </form>
          )}
        </section>
      </div>

    </main>
  );
}
