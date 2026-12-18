import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import PushSettings from "../components/PushSettings";
import PageIntro from "../components/PageIntro";
import TodayCard from "../components/TodayCard";

export default function Notifications() {
  const { user, loading } = useAuth();
  const { t, lang } = useI18n();
  const username = user?.username;
  const [result, setResult] = useState(null);
  const [onlyNew,filterNew]=useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const notifications = result?.username === username ? result?.list : undefined;

  useEffect(() => {
    if (!username) return;
    let controller;

    function refresh() {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      api("/notifications/", { signal })
        .then((list) => {
          if (!signal.aborted) { setResult({ username, list }); setError(false); }
        }).catch(() => { if (!signal.aborted) setError(true); });
    }

    refresh();
    const timer = window.setInterval(refresh, 8000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("deepstep:notifications-read", refresh);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("deepstep:notifications-read", refresh);
    };
  }, [username]);

  async function markRead(body) {
    setBusy(true);
    try {
      await api("/notifications/", { method: "POST", body });
      setResult((current) => current?.username === username ? {
        username, list: current.list.map((item) =>
          item.id === body.id || item.id <= body.through_id ? { ...item, is_read: true } : item),
      } : current);
      setError(false);
      window.dispatchEvent(new Event("deepstep:notifications-read"));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" state={{ next: "/notifications" }} replace />;

  return <div className="max-w-3xl mx-auto space-y-6">
    <PageIntro title={t("nav.notifications")} tone="blue" icon="bell" />
    <PushSettings key={username}/>
    {notifications?.some((item) => !item.is_read) && (
      <button type="button" className="choice-pill" disabled={busy}
        onClick={() => markRead({ through_id: notifications.reduce((max, item) => Math.max(max, item.id), 0) })}>
        {t("notifications.markAll")}
      </button>
    )}
    {error && <p role="alert" className="text-sm">{t("notifications.unavailable")}</p>}
    {!notifications && !error && <p role="status">{t("common.loading")}</p>}
    {notifications?.length === 0 && <p>{t("notifications.empty")}</p>}
    {!!notifications?.length&&<div className="choice-pills">
      <button className="choice-pill" aria-pressed={!onlyNew} onClick={()=>filterNew(false)}>{lang==="en"?"All":lang==="tg"?"Ҳама":"Все"} · {notifications.length}</button>
      <button className="choice-pill" aria-pressed={onlyNew} onClick={()=>filterNew(true)}>{lang==="en"?"Unread":lang==="tg"?"Нахонда":"Непрочитанные"} · {notifications.filter(n=>!n.is_read).length}</button>
    </div>}
    {onlyNew&&!!notifications?.length&&notifications.every(n=>n.is_read)&&<p role="status">{lang==="en"?"All caught up":lang==="tg"?"Ҳама хонда шуд":"Все уведомления прочитаны"}</p>}
    <ul className="space-y-3">
      {notifications?.filter(n=>!onlyNew||!n.is_read).map((item) => {
        const link = /^\/[A-Za-z0-9-]+(?:\/[A-Za-z0-9-]+)*\/?$/.test(item.url);
        return <li key={item.id} className={"glass-panel rounded-2xl p-4 " + (item.is_read ? "" : "border-l-4 border-l-indigo-500")}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-bold">{item.title}</h2>
            <time dateTime={item.created_at} className="text-xs text-slate-600 dark:text-slate-300">
              {new Date(item.created_at).toLocaleString(lang)}
            </time>
          </div>
          <p className="mt-2 text-sm break-words">{item.message}</p>
          {(link || !item.is_read) && <div className="mt-3 flex flex-wrap gap-2">
            {link && <Link className="choice-pill" to={item.url} onClick={item.is_read ? undefined : () => markRead({ id: item.id })}>
              {t("notifications.open")}
            </Link>}
            {!item.is_read && <button type="button" disabled={busy} className="choice-pill" onClick={() => markRead({ id: item.id })}>
              {t("notifications.mark")}
            </button>}
          </div>}
        </li>;
      })}
    </ul>
    <TodayCard only="cards" />
  </div>;
}

