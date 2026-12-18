import Winter from "../components/Winter";
import SpaceRadio from "../components/SpaceRadio";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { api, mediaUrl } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import { LANGUAGES } from "../i18n/messages";
import Dropdown from "./Dropdown";
import QuickNavigation from "./QuickNavigation";
import OrbitTrail from "./OrbitTrail";
import NotificationBell from "./NotificationBell";
import LearningIcon from "./LearningIcon";
import { galaxyCopy } from "../pages/galaxyData";

const navigation = [
  { label: "shell.learning", links: ["home", "challenges", "study-tools", "language-lab", "my-work", "study-journal", "review-cards", "assistant", "sandbox"] },
  { label: "shell.workspace", links: ["statistics", "learning-goal", "bookmarks", "achievements", "title-cases", "notes", "notifications"] },
  { label: "shell.community", links: ["groups", "leaderboard", "feed", "games", "news", "about", "support"] },
  { label: "shell.management", links: ["admin-statistics"] },
];

const icons = {
  home: "m3 11 9-8 9 8v9h-6v-5H9v5H3z",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2a17 17 0 0 1 0 20m0-20a17 17 0 0 0 0 20",
  challenges: "M13 10V3L4 14h7v7l9-11h-7z",
  "my-work": "M4 7V5a2 2 0 0 1 2-2h5l2 3h5a2 2 0 0 1 2 2v11H4Zm0 3h16M8 14h8m-8 3h5",
  "study-journal": "M4 5h16v15H4zM4 9h16M8 3v4m8-4v4m-8 6h2m4 0h2m-8 3h2",
  "language-lab": "M4 4h16v13H9l-5 4V4Zm4 5h8m-8 4h5",
  "study-tools": "M4 5h7v6H4zm9 0h7v6h-7zM4 13h7v6H4zm9 0h7v6h-7z",
  "review-cards": "M4 7h13v13H4zM7 4h13v13m-12-6h6m-6 4h4",
  groups: "M12 11a3 3 0 1 0 0-6m0 6a3 3 0 1 1 0-6M6 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2Zm-4-5a4 4 0 0 1 3-4m14 0a4 4 0 0 1 3 4",
  leaderboard: "M8 21h8m-4-4v4m-6-17h12v5a6 6 0 0 1-12 0V4Zm0 1H3v2a3 3 0 0 0 3 3m12-5h3v2a3 3 0 0 1-3 3",
  feed: "M17 20h5a4 4 0 0 0-4-4M2 20h14v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1ZM15 6a3 3 0 1 1 0 6M12 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  sandbox: "M9 6 3 12l6 6m6-12 6 6-6 6m-2-15-2 18",
  games: "M7 12h4m-2-2v4m6-3h.01m3 2h.01M6 6h12a4 4 0 0 1 4 4l-1 6a2 2 0 0 1-3 1l-3-2H9l-3 2a2 2 0 0 1-3-1l-1-6a4 4 0 0 1 4-4Z",
  news: "M4 4h12v16H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm12 4h4a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6m1-11h5m-5 4h5m-5 4h5",
  notes: "M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5m-1-10 3 3-8 8H9v-4l9-7Z",
  assistant: "M5 5h14v11H9l-4 4V5Zm4 5h6m-6 3h4",
  "title-cases": "M3 8h18v12H3zM2 5h20v3H2zM12 5v15",
  "learning-goal": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 5h.01",
  bookmarks: "M6 4h12v16l-6-4-6 4z",
  achievements: "M12 3 15 9l6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z",
  notifications: "M18 8a6 6 0 1 0-12 0c0 5-3 6-3 9h18c0-3-3-4-3-9Zm-8 12a2 2 0 0 0 4 0",
  statistics: "M4 19h16M6 15V9m6 6V5m6 10v-4",
  "admin-statistics": "M3 4h18v12H3zM7 19h10M7 12V9m5 3V7m5 5v-2",
  profile: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-4 7a7 7 0 0 0-7 7h14a7 7 0 0 0-7-7Z",
  support: "M4 5h16v12H9l-5 4V5Zm4 6h8m-8 3h5",
  about: "M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M6 18 18 6",
  logout: "M18 8l4 4-4 4m4-4H9m4-7V4H4v16h9v-1",
  sun: "M12 3v2m0 14v2m9-9h-2M5 12H3m15.4-6.4L17 7m-10 10-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  moon: "M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z",
};

const accountLinks = new Set(["my-work", "assistant", "achievements", "title-cases", "notes", "notifications", "profile", "statistics", "learning-goal", "bookmarks", "review-cards", "groups"]);

function Icon({ name }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}

function Brand({ onClick }) {
  return (
    <Link to="/" onClick={onClick} className="site-brand">
      <img className="site-mark" src={`${import.meta.env.BASE_URL}favicon.svg?v=6`} width="38" height="38" alt="" />
      <span>DeepStep</span>
    </Link>
  );
}

function MenuContents({ user, t, onNavigate, onLogout }) {
  const { lang } = useI18n();
  const { pathname } = useLocation();
  return (
    <>
      <nav className="site-nav" aria-label={t("shell.navigation")}>
        {navigation.map((group) => ({
          ...group,
          links: group.links.filter((id) => id === "admin-statistics" ? user?.is_staff : user || !accountLinks.has(id)),
        })).filter((group) => group.links.length).map((group) => (
          <div className="site-nav-group" key={group.label}>
            <p className="site-nav-label">{t(group.label)}</p>
            {group.links.map((id) => (
              <NavLink key={id} to={id === "home" ? "/dashboard" : "/" + id} end={id === "home"} className={({ isActive }) => "site-link" + (isActive || (id === "title-cases" && pathname === "/badge-cases") ? " active" : "")} onClick={onNavigate}>
                <Icon name={id} />
                <span>{id === "home" ? galaxyCopy(lang).dashboard : t("nav." + id)}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="site-account">
        {user ? (
          <>
            <Link to="/profile" className="site-profile" onClick={onNavigate}>
              {user.avatar ? <img src={mediaUrl(user.avatar)} alt="" /> : <span className="site-avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</span>}
              <span className="min-w-0">
                <strong className="block truncate">{user.username}</strong>
                <span className="site-account-xp">{user.xp} XP</span>
              </span>
            </Link>
            <button type="button" onClick={onLogout} className="site-tool" title={t("nav.logout")} aria-label={t("nav.logout")}>
              <Icon name="logout" />
            </button>
          </>
        ) : (
          <Link to="/login" onClick={onNavigate} className="gradient-btn w-full rounded-lg px-3 py-2 text-center text-sm">
            {t("nav.login")}
          </Link>
        )}
      </div>
    </>
  );
}

export default function Layout() {
  const { user, setUser, logout } = useAuth();
  const { lang, setLang, t } = useI18n();
  const { pathname } = useLocation();
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "dark");
  const drawer = useRef(null);
  const pathSection = pathname.split("/")[1] || "home";
  const section = pathSection === "badge-cases" ? "title-cases" : pathSection;
  const activeLabel = section === "dashboard" ? galaxyCopy(lang).dashboard
    : icons[section] || section === "login" ? t("nav." + section) : "";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    function closeOnDesktop(event) {
      if (event.matches) drawer.current?.close();
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  function closeMenu() {
    drawer.current?.close();
  }

  function handleLogout() {
    closeMenu();
    logout();
  }

  function handleLangChange(next) {
    setLang(next);
    if (user && next !== user.language) {
      api("/users/me/", { method: "PATCH", body: { language: next } })
        .then((profile) => setUser((current) => current?.username === profile.username ? profile : current))
        .catch(() => {});
    }
  }

  const themeLabel = t(theme === "dark" ? "shell.light" : "shell.dark");

  return (
    <div className="site-shell">
      <a href="#main-content" className="site-skip">{t("shell.skip")}</a>
      <aside className="site-sidebar">
        <div className="site-sidebar-brand">
          <Brand />
          <Link to="/galaxy" className="site-galaxy-link"><LearningIcon name="astronomy" bare />{galaxyCopy(lang).back}</Link>
        </div>
        <MenuContents user={user} t={t} onLogout={handleLogout} />
      </aside>
      <dialog
        ref={drawer}
        id="mobile-navigation"
        className="site-drawer"
        aria-label={t("shell.navigation")}
        onClick={(event) => { if (event.target === event.currentTarget) closeMenu(); }}
      >
        <div className="site-drawer-content">
          <div className="site-drawer-head">
            <Brand onClick={closeMenu} />
            <button type="button" className="site-tool" aria-label={t("shell.closeMenu")} onClick={closeMenu}><Icon name="close" /></button>
          </div>
          <MenuContents user={user} t={t} onNavigate={closeMenu} onLogout={handleLogout} />
        </div>
      </dialog>

      <div className="site-column">
        <header className="site-topbar">
          <div className="site-mobile-head">
            <button type="button" className="site-tool" aria-label={t("shell.openMenu")} aria-haspopup="dialog" aria-controls="mobile-navigation" onClick={() => drawer.current?.showModal()}>
              <Icon name="menu" />
            </button>
            <Brand />
          </div>
          <nav className="site-breadcrumb" aria-label={t("shell.location")}>
            <Link to="/">DeepStep</Link>
            {activeLabel && <><span aria-hidden="true">/</span><span aria-current="page">{activeLabel}</span></>}
          </nav>
          <QuickNavigation />
          <div className="site-tools">
            <><SpaceRadio className="site-tool" /><NotificationBell className="site-tool" /></>
            <Dropdown
              label={t("shell.language")}
              value={lang}
              onChange={handleLangChange}
              options={LANGUAGES.map((item) => ({ ...item, badge: item.value.toUpperCase() }))}
              align="end"
              className="select-language"
              icon={<Icon name="globe" />}
              showMenuTitle
            />
            <Winter className="site-tool"/><button type="button" className="site-tool" title={themeLabel} aria-label={themeLabel} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              <Icon name={theme === "dark" ? "sun" : "moon"} />
            </button>
          </div>
        </header>
        <main data-area={pathname.split("/")[1]} id="main-content" tabIndex={-1} className="site-main">
          <OrbitTrail pathname={pathname} />
          <div key={pathname} className="route-enter"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}

