import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { MemberAvatar, TitleBadge } from "../components/MemberBadge";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const statCard = "stats-card rounded-2xl border border-slate-200 p-4 dark:border-slate-800";
const periods = ["7", "30", "all"];
const schoolSubjects = ["algebra", "physics", "chemistry"];

function useStatistics(path, account) {
  const [loaded, setLoaded] = useState(null);
  const key = account + ":" + path;
  useEffect(() => {
    if (!path || !account) return;
    let active = true;
    api(path)
      .then((data) => { if (active) setLoaded({ key, data }); })
      .catch(() => { if (active) setLoaded({ key, error: true }); });
    return () => { active = false; };
  }, [key, path, account]);
  return loaded?.key === key ? loaded : null;
}

function subjectName(subject, t) {
  if (schoolSubjects.includes(subject.slug)) return t("study." + subject.slug);
  return subject.name || subject.slug;
}

function Metrics({ values }) {
  const { t } = useI18n();
  return (
    <dl className="stats-metrics">
      {values.map(([label, value]) => (
        <div key={label} className={statCard}>
          <dt className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t(label)}</dt>
          <dd className="text-2xl font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Summary({ data, privateLinks = false }) {
  const { t, lang } = useI18n();
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium" });
  const { member, totals, subjects, results, titles } = data;
  const achievements = titles.filter((title) => title.source === "achievement");
  const cases = titles.filter((title) => title.source === "case");

  function titleGroup(items, label, path) {
    return (
      <section className={statCard + " space-y-3"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t(label)}</h3>
          {privateLinks && <Link to={path} className="text-sm underline">{t("stats.open")}</Link>}
        </div>
        {items.length ? (
          <ul className="flex flex-wrap gap-2">
            {items.map((item) => <li key={item.code}><TitleBadge title={item} /></li>)}
          </ul>
        ) : <p className="text-sm">{t("stats.none")}</p>}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <header className="member-hero">
        <MemberAvatar member={member} className="size-16 text-xl" />
        <div className="min-w-0">
          <h2 className="break-words text-xl font-bold">{member.username}</h2>
          <div className="flex flex-wrap gap-1"><TitleBadge title={member.title} /><TitleBadge title={member.badge} /></div>
          {member.last_activity && <p className="mt-1 text-sm">{t("stats.last")} {date.format(new Date(member.last_activity))}</p>}
        </div>
      </header>
      <Metrics values={[
        ["publicProfile.balance", member.xp], ["stats.quizRuns", totals.quiz_runs],
        ["stats.quizCorrect", totals.quiz_correct + " / " + totals.quiz_questions],
        ["stats.reviews", totals.study_reviews], ["stats.written", totals.written_reviews],
        ["stats.trainings", totals.trainings], ["mistakes.fixed", totals.fixed], ["mistakes.open", totals.open],
      ]} />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {titleGroup(achievements, "achievement.completed", "/achievements")}
        {titleGroup(cases, "cases.collection", "/title-cases")}
      </div>
      <section className={statCard + " space-y-3"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t("publicProfile.subjects")}</h3>
          {privateLinks && <Link to="/my-work/progress" className="text-sm underline">{t("progress.title")}</Link>}
        </div>
        {subjects.length ? (
          <div className="overflow-x-auto">
            <table className="stats-table w-full min-w-[32rem] text-left text-sm">
              <thead><tr>
                <th scope="col">{t("quiz.category")}</th><th scope="col">XP</th>
                <th scope="col">{t("stats.quizRuns")}</th><th scope="col">{t("stats.reviews")}</th>
                <th scope="col">{t("mistakes.fixed")}</th><th scope="col">{t("mistakes.open")}</th>
              </tr></thead>
              <tbody>
                {subjects.map((subject) => (
                  <tr key={subject.slug}>
                    <th scope="row">{subjectName(subject, t)}</th>
                    <td>{subject.xp}</td><td>{subject.quizzes}</td><td>{subject.reviews}</td><td>{subject.fixed}</td><td>{subject.open}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm">{t("stats.none")}</p>}
      </section>
      <section className={statCard + " space-y-3"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t("stats.recent")}</h3>
          {privateLinks && <Link to="/my-work" className="text-sm underline">{t("nav.my-work")}</Link>}
        </div>
        {results.length ? (
          <ul className="stats-results">
            {results.map((result) => {
              const subject = subjects.find((item) => item.slug === result.subject);
              const path = result.kind === "training" ? "/my-work/training/" + result.id
                : result.kind === "study" ? "/my-work/" + result.id
                : result.kind === "written" ? "/challenges?mode=written" : "/challenges";
              const label = subject ? subjectName(subject, t) : t("stats.kind." + result.kind);
              return (
                <li key={result.kind + ":" + result.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                  <div>
                    {privateLinks ? <Link to={path} className="font-semibold underline">{label}</Link> : <strong>{label}</strong>}
                    {subject && <small className="ml-2 text-slate-600 dark:text-slate-300">{t("stats.kind." + result.kind)}</small>}
                  </div>
                  <span className="tabular-nums">
                    {result.total !== undefined ? result.score + " / " + result.total
                      : result.score ?? (result.verdict ? t("study.verdict." + result.verdict) : "—")}
                  </span>
                  <time dateTime={result.date} className="text-xs text-slate-600 dark:text-slate-300">{date.format(new Date(result.date))}</time>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm">{t("stats.none")}</p>}
      </section>
    </section>
  );
}

function Status({ response }) {
  const { t } = useI18n();
  if (!response) return <p role="status">{t("common.loading")}</p>;
  return response.error ? <p role="alert">{t("stats.error")}</p> : null;
}

export default function Statistics() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const personal = useStatistics("/statistics/me/", user?.username);
  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="space-y-5">
      <PageIntro title={t("nav.statistics")} description={t("stats.personalIntro")} mark="↗" />
      <Status response={personal} />
      {personal?.data && <Summary data={personal.data} privateLinks />}
    </div>
  );
}

export function AdminStatistics() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [selected, setSelected] = useState(null);
  const account = user?.is_staff ? user.username : "";
  const filter = params.get("period");
  const period = periods.includes(filter) ? filter : "7";
  const site = useStatistics("/statistics/admin/?period=" + period, account);
  const matches = useStatistics(submitted && "/statistics/admin/users/?q=" + encodeURIComponent(submitted), account);
  const learner = useStatistics(selected && "/statistics/admin/users/" + selected + "/", account);

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.is_staff) return <p role="alert">{t("stats.forbidden")}</p>;

  function search(event) {
    event.preventDefault();
    setSubmitted(query.trim());
    setSelected(null);
  }

  const totals = site?.data?.totals;
  const subjects = site?.data?.subjects || [];
  return (
    <div className="space-y-5">
      <PageIntro title={t("nav.admin-statistics")} description={t("stats.adminIntro")} tone="blue" mark="▥" />
      <Link to="/question-reports" className="choice-pill inline-flex">{t("report.admin")}</Link>
      <div className="choice-pills" role="group" aria-label={t("stats.period")}>
        {periods.map((value) => (
          <button key={value} type="button" className="choice-pill" aria-pressed={value === period}
            onClick={() => setParams({ period: value })}>{t("stats.period." + value)}</button>
        ))}
      </div>
      <Status response={site} />
      {totals && <Metrics values={[
        ["stats.users", totals.users], ["stats.registrations", totals.registrations], ["stats.active", totals.active],
        ["stats.quizRuns", totals.quiz_runs], ["stats.reviews", totals.study_reviews],
        ["stats.written", totals.written_reviews], ["stats.trainings", totals.trainings],
      ]} />}
      {site?.data && (
        <section className={statCard + " space-y-3"}>
          <h2 className="font-semibold">{t("stats.popular")}</h2>
          {subjects.length ? <ul className="grid gap-3 sm:grid-cols-2">
            {subjects.map((item) => (
              <li key={item.slug} className="space-y-1">
                <p className="flex justify-between gap-2 text-sm"><span>{subjectName(item, t)}</span><strong>{item.count}</strong></p>
                <progress value={item.count} max={subjects[0].count} aria-label={subjectName(item, t)}
                  className="stats-progress block h-1.5 w-full" />
              </li>
            ))}
          </ul> : <p className="text-sm">{t("stats.none")}</p>}
        </section>
      )}
      <section className={statCard + " space-y-3"}>
        <h2 className="font-semibold">{t("stats.find")}</h2>
        <form onSubmit={search} className="flex flex-wrap gap-2">
          <input type="search" aria-label={t("stats.username")} placeholder={t("stats.username")} maxLength={150}
            value={query} onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 grow rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700" />
          <button className="gradient-btn rounded-xl px-4 py-2 text-sm" type="submit">{t("stats.search")}</button>
        </form>
        {submitted && <Status response={matches} />}
        {matches?.data && (matches.data.length ? (
          <ul className="flex flex-wrap gap-2">
            {matches.data.map((item) => (
              <li key={item.id}><button type="button" className="choice-pill" aria-pressed={item.id === selected}
                onClick={() => setSelected(item.id)}>{item.username}</button></li>
            ))}
          </ul>
        ) : <p className="text-sm">{t("stats.noMatch")}</p>)}
      </section>
      {selected && <Status response={learner} />}
      {learner?.data && <Summary data={learner.data} />}
    </div>
  );
}
