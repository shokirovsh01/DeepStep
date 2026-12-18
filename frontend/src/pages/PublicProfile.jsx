import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import CareerShowcase from "../components/CareerShowcase";
import { ProfilePortfolio } from "../components/Portfolio";
import { MemberAvatar, TitleBadge } from "../components/MemberBadge";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

export default function PublicProfile() {
  const { username } = useParams();
  const { user, loading } = useAuth();
  const { t, lang } = useI18n();
  const [loaded, setLoaded] = useState(null);
  const viewer = user?.username;

  useEffect(() => {
    if (!viewer) return;
    let active = true;
    api("/profiles/" + encodeURIComponent(username) + "/")
      .then((profile) => { if (active) setLoaded({ viewer, username, profile }); })
      .catch(() => { if (active) setLoaded({ viewer, username, error: true }); });
    return () => { active = false; };
  }, [username, viewer]);

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;
  const current = loaded?.username === username && loaded?.viewer === viewer ? loaded : null;
  const profile = current?.profile;
  const strongest = profile?.categories[0];
  const feed = "/feed?author=" + encodeURIComponent(username);
  const dates = new Intl.DateTimeFormat(lang, { dateStyle: "medium" });

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap gap-2">
        <Link to="/leaderboard" className="choice-pill">← {t("rank.title")}</Link>
        {profile && <Link className="choice-pill" to={viewer === username ? "/friends" : "/friends?user="+encodeURIComponent(username)}>{viewer === username ? "Мои друзья" : "Добавить в друзья"}</Link>}
        {profile && viewer === username && <Link to="/profile" className="choice-pill">{t("shell.profileSettings")}</Link>}
      </div>
      {!current && <p role="status">{t("common.loading")}</p>}
      {current?.error && <p role="alert">{t("publicProfile.error")}</p>}
      {profile && (
        <>
          <header className="member-hero member-dossier">
            <MemberAvatar member={profile} className="member-hero-avatar size-20 text-3xl sm:size-24" />
            <div className="min-w-0 flex-1 space-y-2">
              <h1 className="break-words text-3xl font-extrabold sm:text-4xl">{profile.username}</h1>
              <div className="flex flex-wrap gap-1"><TitleBadge title={profile.title} /><TitleBadge title={profile.badge} /></div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {t("publicProfile.since")} <time dateTime={profile.created_at}>{dates.format(new Date(profile.created_at))}</time>
              </p>
              {profile.bio && <p className="max-w-prose whitespace-pre-wrap break-words text-sm">{profile.bio}</p>}
            </div>
          </header>

          <dl className="member-metrics">
            <div><dt>{t("publicProfile.place")}</dt><dd>#{profile.rank}</dd></div>
            <div><dt>{t("publicProfile.balance")}</dt><dd>{profile.xp} <small>XP</small></dd></div>
            <div><dt>{t("publicProfile.published")}</dt><dd>{profile.public_solution_count}</dd></div>
          </dl>

          {profile.achievements?.length > 0 && (
            <section className="member-section">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">{t("achievement.completed")}</h2>
                {viewer === username && <Link to="/achievements" className="text-sm font-semibold underline">{t("achievement.gallery")}</Link>}
              </div>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {profile.achievements.map((item) => (
                  <li key={item.code} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <TitleBadge title={item} />
                    <p className="text-sm">{t("achievement.reason." + item.code)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <CareerShowcase key={"career:"+username} username={username}/>
          <ProfilePortfolio key={username} username={username} />
          <div className="member-details">
            <section className="member-section">
              <h2 className="text-lg font-bold">{t("publicProfile.subjects")}</h2>
              {strongest ? (
                <ul className="space-y-2">
                  {profile.categories.map((item, index) => (
                    <li key={item.slug}>
                      <Link to={"/leaderboard?category=" + encodeURIComponent(item.slug)} className="member-subject">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <strong>{item.name}</strong><span className="shrink-0 tabular-nums">{item.xp} XP</span>
                        </div>
                        {index === 0 && <p className="text-xs font-semibold text-teal-800 dark:text-teal-200">{t("publicProfile.strongest")}</p>}
                        <progress aria-label={item.name} value={item.xp} max={Math.max(1, strongest.xp)}
                          className="block h-1.5 w-full accent-teal-700 dark:accent-teal-400" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm">{t("publicProfile.empty")}</p>}
            </section>
            <section className="member-section">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">{t("publicProfile.activity")}</h2>
                {profile.public_solution_count > 0 && (
                  <Link to={feed} className="text-sm font-semibold underline">{t("publicProfile.feed")}</Link>
                )}
              </div>
              {profile.recent_solutions.length ? (
                <ul className="space-y-2">
                  {profile.recent_solutions.map((item) => (
                    <li key={item.id}>
                      <Link to={feed + "#solution-" + item.id} className="member-solution">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <strong className="min-w-0 break-words">{item.title}</strong>
                          <time dateTime={item.created_at} className="text-xs">{dates.format(new Date(item.created_at))}</time>
                        </div>
                        <p className="text-xs font-semibold text-teal-800 dark:text-teal-200">{item.challenge}</p>
                        {item.summary && <p className="line-clamp-2 break-words text-sm">{item.summary}</p>}
                        <p className="text-xs text-slate-600 dark:text-slate-300">{t("publicProfile.likes")} {item.likes}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm">{t("publicProfile.noActivity")}</p>}
            </section>
          </div>
        </>
      )}
    </section>
  );
}

