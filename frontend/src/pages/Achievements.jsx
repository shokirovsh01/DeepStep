import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api/client";
import { TitleBadge } from "../components/MemberBadge";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

function AchievementCard({ item, active, busy, onChoose }) {
  const { t } = useI18n();
  return (
    <li className={"grid content-start gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800 case-collection-" + item.tier}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TitleBadge title={item} />
        {item.earned && <span className="text-xs font-semibold text-teal-800 dark:text-teal-200">{t("achievement.earned")}</span>}
      </div>
      <p className="text-sm">{t("achievement.reason." + item.code)}</p>
      {item.earned ? (
        <div>
          <button type="button" className="choice-pill" disabled={busy || active} onClick={() => onChoose(item.code)}>
            {t(active ? "cases.active" : "cases.wear")}
          </button>
        </div>
      ) : (
        <div className="space-y-1">
          <p className="text-xs font-semibold tabular-nums">{item.current}/{item.target}</p>
          <progress value={item.current} max={item.target} aria-label={t("titles." + item.code)}
            className="block h-1.5 w-full accent-teal-700 dark:accent-teal-400" />
        </div>
      )}
    </li>
  );
}

export default function Achievements() {
  const { user, setUser, loading } = useAuth();
  const { t } = useI18n();
  const [loaded, setLoaded] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const username = user?.username;

  useEffect(() => {
    if (!username) return;
    let active = true;
    api("/achievements/")
      .then((data) => { if (active) setLoaded({ username, data }); })
      .catch(() => { if (active) setLoaded({ username, error: true }); });
    return () => { active = false; };
  }, [username]);

  const current = loaded?.username === username ? loaded : null;
  const data = current?.data;
  const earned = data?.achievements.filter((item) => item.earned) || [];
  const pending = data?.achievements.filter((item) => !item.earned) || [];

  async function chooseTitle(code) {
    setBusy(true);
    setError("");
    try {
      const result = await api("/titles/active/", { method: "POST", body: { code } });
      setLoaded({ username, data: { ...data, active: result.active } });
      setUser((member) => member?.username === username ? { ...member, title: result.active } : member);
    } catch {
      setError("achievement.error");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <PageIntro title={t("achievement.gallery")} description={t("achievement.description")} tone="gold" />
      <div className="choice-pills">
        <Link to={"/profiles/" + encodeURIComponent(username)} className="choice-pill">{t("publicProfile.viewMine")}</Link>
        <Link to="/my-work/progress" className="choice-pill">{t("progress.title")}</Link>
        {data?.active && <button type="button" className="choice-pill" disabled={busy} onClick={() => chooseTitle("")}>{t("cases.clear")}</button>}
      </div>
      {!current && <p role="status">{t("common.loading")}</p>}
      {(current?.error || error) && <p role="alert">{t(error || "achievement.error")}</p>}
      {data && (
        <>
          <section className="space-y-3">
            <h2 className="flex items-baseline gap-2 text-xl font-semibold">
              {t("achievement.completed")}
              <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{earned.length}/{data.achievements.length}</span>
            </h2>
            {earned.length ? (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {earned.map((item) => (
                  <AchievementCard key={item.code} item={item} active={data.active?.code === item.code}
                    busy={busy} onChoose={chooseTitle} />
                ))}
              </ul>
            ) : <p className="text-sm">{t("achievement.empty")}</p>}
          </section>
          {pending.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xl font-semibold">{t("achievement.pending")}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {pending.map((item) => <AchievementCard key={item.code} item={item} />)}
              </ul>
            </section>
          )}
        </>
      )}
    </section>
  );
}
