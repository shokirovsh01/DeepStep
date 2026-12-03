import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import { nativeApp } from "../context/useMobileLayout";
import { LANGUAGES } from "../i18n/messages";
import Dropdown from "./Dropdown";
import QuickNavigation from "./QuickNavigation";
import "./mobile.css";

const paths = {
  home: "m3 11 9-8 9 8v9h-6v-5H9v5H3z",
  study: "M3 5c4-1 6-1 9 2 3-3 5-3 9-2v14c-4-1-6-1-9 2-3-3-5-3-9-2zM12 7v14",
  work: "M4 7V5a2 2 0 0 1 2-2h5l2 3h5a2 2 0 0 1 2 2v11H4Zm0 3h16M8 14h8m-8 3h5",
  assistant: "M4 5h16v12H9l-5 4Zm4 6h8m-8 3h5",
  profile: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-4 7a7 7 0 0 0-7 7h14a7 7 0 0 0-7-7Z",
  bell: "M18 8a6 6 0 1 0-12 0c0 5-3 6-3 9h18c0-3-3-4-3-9Zm-8 12a2 2 0 0 0 4 0",
  sun: "M12 3v2m0 14v2m9-9h-2M5 12H3m15.4-6.4L17 7m-10 10-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  moon: "M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 0 0 20 15.5Z",
  cards: "M4 7h13v13H4zM7 4h13v13m-12-6h6m-6 4h4",
  bolt: "M13 10V3L4 14h7v7l9-11h-7z",
  camera: "M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11H3V8a1 1 0 0 1 1-1Zm12 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  chart: "M4 19h16M6 15V9m6 6V5m6 10v-4",
  settings: "M4 7h16M4 17h16M8 4v6m8 4v6",
};

export function MobileIcon({ name }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

const study = ["challenges", "daily", "ai-quiz", "exam", "practice", "study-tools", "language-lab", "language-check", "typing", "vocabulary", "dictation", "english-dialogues", "skill-map", "homework", "adaptive-practice", "workshop", "formulas", "units", "formula-trainer", "study-journal", "study-plan", "learning-paths", "notes-quiz", "laboratory", "diagnostic", "shared-quizzes", "sandbox", "review-cards"];
export default function MobileLayout() {
  const { user, setUser } = useAuth();
  const { lang, setLang, t } = useI18n();
  const { pathname } = useLocation();
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "dark");
  const [available, setAvailable] = useState(() => navigator.onLine ? null : false);
  const section = pathname.split("/")[1];
  const active = pathname === "/" || pathname === "/mobile" ? "home"
    : study.includes(section) ? "study"
    : section === "my-work" ? "work"
    : section === "assistant" ? "assistant" : "profile";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#151923" : "#f3f5fa");
  }, [theme]);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    let check;
    let timeout;
    function verify() {
      check?.abort();
      window.clearTimeout(timeout);
      if (!navigator.onLine) { setAvailable(false); return; }
      const signal = new AbortController();
      check = signal;
      const deadline = window.setTimeout(() => { setAvailable(false); signal.abort(); }, 4000);
      timeout = deadline;
      api("/health/", { auth: false, signal: signal.signal })
        .then((data) => { if (!signal.signal.aborted) setAvailable(data?.status === "ok" && data?.project === "DeepStep"); })
        .catch(() => { if (!signal.signal.aborted) setAvailable(false); })
        .finally(() => window.clearTimeout(deadline));
    }
    function foreground() { if (!document.hidden) verify(); }
    verify();
    window.addEventListener("online", verify);
    window.addEventListener("offline", verify);
    document.addEventListener("visibilitychange", foreground);
    return () => {
      check?.abort();
      window.clearTimeout(timeout);
      window.removeEventListener("online", verify);
      window.removeEventListener("offline", verify);
      document.removeEventListener("visibilitychange", foreground);
    };
  }, []);

  function changeLanguage(next) {
    setLang(next);
    if (user && user.language !== next) {
      api("/users/me/", { method: "PATCH", body: { language: next } })
        .then((profile) => setUser((current) => current?.username === profile.username ? profile : current))
        .catch(() => {});
    }
  }

  const tabs = [
    ["home", "/mobile", t("mobile.tabHome")],
    ["study", "/challenges", t("mobile.study")],
    ["work", "/my-work", t("nav.my-work")],
    ["assistant", "/assistant", t("mobile.ai")],
    ["profile", "/mobile/menu", t("mobile.more")],
  ];

  return <div className="app-shell">
    <a className="site-skip" href="#main-content">{t("shell.skip")}</a>
    <header className="app-top">
      <div className="app-width app-top-inner">
        <Link className="app-brand" to="/mobile"><img src="/favicon.svg?v=6" width="36" height="36" alt="" />DeepStep</Link>
        <div className="app-actions">
          <QuickNavigation compact />
          {user && <Link className="app-icon-btn" to="/notifications" aria-label={t("nav.notifications")}><MobileIcon name="bell" /></Link>}
          <button className="app-icon-btn" type="button" aria-label={t(theme === "dark" ? "shell.light" : "shell.dark")} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><MobileIcon name={theme === "dark" ? "sun" : "moon"} /></button>
        </div>
      </div>
    </header>
    <main className="app-width app-main" id="main-content" tabIndex={-1}>
      {available === false && <div className="app-connection" role="status">
        <span>{t("mobile.offline")}</span>{nativeApp && <><a href="/offline-preview">Автономный режим</a><a href="/__android/settings">{t("mobile.server")}</a></>}
      </div>}
      {pathname === "/mobile/menu" && <div className="app-preferences">
        <Dropdown label={t("shell.language")} value={lang} onChange={changeLanguage} options={LANGUAGES} />
        {nativeApp && <a className="app-settings" href="/__android/settings"><MobileIcon name="settings" />{t("mobile.server")}</a>}
      </div>}
      <Outlet />
    </main>
    <nav className="app-tabs" aria-label={t("shell.navigation")}>
      <div className="app-width app-tab-row">
        {tabs.map(([id, path, label]) => {
          const needsAccount = !user && (id === "work" || id === "assistant");
          return <Link key={id} to={needsAccount ? "/login" : path} state={needsAccount ? { next: path } : undefined} aria-current={active === id ? "page" : undefined}>
            <span className="app-tab-icon"><MobileIcon name={id} /></span><span>{label}</span>
          </Link>;
        })}
      </div>
    </nav>
  </div>;
}
