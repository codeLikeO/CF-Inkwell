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
          <div role="alert" className="fixed bottom-4 left-1/2 z-[90] flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-wrap items-center gap-3 rounded-[12px] border border-destructive/40 bg-[var(--mac-panel-raised)] p-3 text-[13px] shadow-[var(--mac-shadow-popover)]">
            <p className="min-w-0 flex-1 text-destructive">{t("cloud.unsaved", { message: errorText(sync.error) })}</p>
            <Button size="sm" variant="outline" onClick={exportDrafts}>{t("下载当前稿件")}</Button>
            <Button size="sm" onClick={() => void flushCloud()}>{t("重试保存")}</Button>
          </div>
        )}
        {error && <div role="alert" className="fixed bottom-4 right-4 z-[90] rounded-[10px] border border-destructive bg-[var(--mac-panel-raised)] p-3 text-[13px] text-destructive shadow-[var(--mac-shadow-popover)]">{errorText(error)}</div>}
        <Button className="fixed bottom-4 right-4 z-[80] rounded-[8px]" variant="outline" onClick={() => void logout()} disabled={busy} title={t("保存后退出登录")}>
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
    <main className="min-h-[100dvh] bg-[var(--mac-canvas)] text-[var(--mac-text)]">
      <header className="bg-background px-2 pt-2 sm:px-4">
        <nav className="mx-auto flex min-h-[52px] max-w-6xl items-center justify-between rounded-[14px] border border-[var(--mac-border-soft)] bg-[color-mix(in_srgb,var(--mac-window)_78%,transparent)] px-3 shadow-[0_1px_2px_rgba(24,24,28,0.06),0_8px_24px_rgba(24,24,28,0.05)] backdrop-blur-2xl sm:px-4">
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-[var(--mac-accent)] text-[var(--mac-on-accent)] shadow-[0_1px_3px_rgba(40,32,20,0.28)]"><Feather aria-hidden="true" className="h-4 w-4" /></span>
            <span className="text-[14px] font-semibold tracking-[-0.01em]">CF-Inkwell</span>
          </div>
          <div className="flex items-center gap-1"><ThemeToggle /><LanguageSwitch /></div>
        </nav>
      </header>

      <div className="mx-auto grid min-h-[calc(100dvh-64px)] max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-20">
        <section className="hidden max-w-xl lg:block">
          <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--mac-accent-text)]"><Feather aria-hidden="true" className="h-3.5 w-3.5" />{t("Personal Literary Desk")}</p>
          <h1 className="mt-4 text-[44px] font-bold leading-[1.05] tracking-[-0.035em] text-[var(--mac-text)]">{t("你的私人书房。登录后，继续写下故事。")}</h1>
          <p className="mt-5 text-[16px] leading-relaxed text-[var(--mac-text-secondary)]">{t("安静落笔，即时成书。在纸墨之间打磨每一个章节，并随时以手工翻页的方式审阅你的作品。")}</p>
          <div className="mt-8 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-[12px] border border-[var(--mac-border-soft)] bg-[var(--mac-panel)] p-4 shadow-[var(--mac-shadow-panel)]"><ShieldCheck aria-hidden="true" className="h-[18px] w-[18px] text-[var(--mac-accent)]" /><p className="mt-2.5 text-[13px] font-medium text-[var(--mac-text)]">{t("仅限本人访问 · 不开放注册")}</p></div>
            <div className="rounded-[12px] border border-[var(--mac-border-soft)] bg-[var(--mac-panel)] p-4 shadow-[var(--mac-shadow-panel)]"><LockKeyhole aria-hidden="true" className="h-[18px] w-[18px] text-[var(--mac-accent)]" /><p className="mt-2.5 text-[13px] font-medium text-[var(--mac-text)]">{t("私人书房 · 云端存档")}</p></div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-md rounded-[14px] border border-[var(--mac-border-soft)] bg-[var(--mac-panel)] p-6 shadow-[var(--mac-shadow-panel)] sm:p-8">
          <div className="mb-7 flex items-start justify-between gap-4">
            <div><p className="text-[12px] font-semibold text-[var(--mac-accent-text)]">CF-Inkwell</p><h1 className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] text-[var(--mac-text)]">{t("login.title")}</h1><p className="mt-1.5 text-[13px] leading-relaxed text-[var(--mac-text-secondary)]">{t("你的私人书房。登录后，继续写下故事。")}</p></div>
            <Feather aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--mac-accent)]" />
          </div>
          {checking ? (
            <p role="status" className="rounded-[8px] bg-[var(--mac-row-hover)] p-3 text-[13px] text-[var(--mac-text-secondary)]">{t("正在连接书房…")}</p>
          ) : (
            <form className="space-y-5" onSubmit={login}>
              <label className="block space-y-1.5 text-[12px] font-semibold text-[var(--mac-text)]" htmlFor="login-username"><span>{t("账号")}</span><input id="login-username" required autoFocus maxLength={200} autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="h-9 w-full rounded-[7px] border border-[var(--mac-control-border)] bg-[var(--mac-control-bg)] px-3 text-[13px] font-normal text-[var(--mac-text)] shadow-[var(--mac-control-shadow)] outline-none focus-visible:border-[var(--mac-accent)] focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--mac-accent)_30%,transparent)]" /></label>
              <label className="block space-y-1.5 text-[12px] font-semibold text-[var(--mac-text)]" htmlFor="login-password"><span>{t("密码")}</span><input id="login-password" required maxLength={1024} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="h-9 w-full rounded-[7px] border border-[var(--mac-control-border)] bg-[var(--mac-control-bg)] px-3 text-[13px] font-normal text-[var(--mac-text)] shadow-[var(--mac-control-shadow)] outline-none focus-visible:border-[var(--mac-accent)] focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--mac-accent)_30%,transparent)]" /></label>
              {error && <p role="alert" className="rounded-[8px] border border-destructive/30 bg-destructive/10 p-3 text-[13px] text-destructive">{errorText(error)}</p>}
              <Button type="submit" disabled={busy} size="lg" className="w-full"><LockKeyhole aria-hidden="true" />{busy ? t("正在登录…") : t("进入书房")}</Button>
              <p className="text-center text-[12px] text-[var(--mac-text-tertiary)]">{t("仅限本人访问 · 不开放注册")}</p>
            </form>
          )}
        </section>
      </div>

    </main>
  );
}
