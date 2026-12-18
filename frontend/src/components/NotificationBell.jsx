import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import LearningIcon from "./LearningIcon";

export default function NotificationBell({ className }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const username = user?.username;
  const [summary, setSummary] = useState(null);
  const count = summary?.username === username ? summary?.count : 0;

  useEffect(() => {
    if (!username || user.offline) return;
    let controller;
    function refresh() {
      if (document.hidden || !navigator.onLine) return;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      api("/notifications/?summary=1", { signal })
        .then(({ unread }) => { if (!signal.aborted) setSummary({ username, count: unread }); })
        .catch(() => {});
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
  }, [username, user?.offline]);

  if (!user) return null;
  const label = t("nav.notifications");
  return <Link to="/notifications" className={"notification-bell " + className} aria-label={count ? label + " (" + count + ")" : label} title={label}>
    <LearningIcon name="bell" bare />
    {count > 0 && <span aria-hidden="true">{count > 99 ? "99+" : count}</span>}
  </Link>;
}

