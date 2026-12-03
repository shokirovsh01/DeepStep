import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import PageIntro from "../components/PageIntro";
import TodayCard from "../components/TodayCard";

export default function Notifications() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    api("/notifications/")
      .then(setNotifications)
      .catch((err) => setError(err.message));

    // Mark as read on load
    api("/notifications/", { method: "POST" }).catch(() => {});
  }, [user]);

  if (loading) return <p className="text-slate-500 py-8 text-center">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageIntro title={t("nav.notifications")} description={t("shell.notificationsIntro")} tone="blue" mark="·" />
      <TodayCard only="cards" />

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {notifications.map((item) => (
          <div
            key={item.id}
            className={`p-5 rounded-2xl border transition-colors ${
              item.is_read
                ? "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800/80"
                : "bg-indigo-50/50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-900/50"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">{item.title}</h3>
              <span className="text-[10px] text-slate-400 font-medium">
                {new Date(item.created_at).toLocaleString()}
              </span>
            </div>
            <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {item.message}
            </p>
          </div>
        ))}

        {!notifications.length && (
          <div className="py-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 text-slate-500">
            <svg className="w-10 h-10 mx-auto text-slate-400 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            <p className="text-xs">Уведомлений пока нет.</p>
          </div>
        )}
      </div>
    </div>
  );
}
