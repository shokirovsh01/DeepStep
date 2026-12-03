import { useEffect, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import BookmarkButton from "../components/BookmarkButton";
import { PublishWork } from "../components/Portfolio";
import PageIntro from "../components/PageIntro";
import StudyPractice from "../components/StudyPractice";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const subjects = ["algebra", "physics", "chemistry"];
const studyPath = "/challenges?mode=study";

export default function MyWork() {
  const { user, loading } = useAuth();
  const { lang, t } = useI18n();
  const { workId } = useParams();
  const [params, setParams] = useSearchParams();
  const [loaded, setLoaded] = useState(null);

  const filter = params.get("subject");
  const subject = subjects.includes(filter) ? filter : "";
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const query = new URLSearchParams({ page: String(page) });
  if (subject) query.set("subject", subject);
  const path = workId ? "/study/works/" + encodeURIComponent(workId) + "/" : "/study/works/?" + query;
  const username = user?.username;
  const requestKey = username + ":" + path;

  useEffect(() => {
    if (!username) return;
    let active = true;
    api(path)
      .then((data) => { if (active) setLoaded({ key: requestKey, data }); })
      .catch(() => { if (active) setLoaded({ key: requestKey, error: true }); });
    return () => { active = false; };
  }, [path, requestKey, username]);

  function selectSubject(value) {
    setParams(value ? { subject: value } : {});
  }

  function selectPage(value) {
    const next = new URLSearchParams(query);
    next.set("page", String(value));
    setParams(next);
  }

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  const current = loaded?.key === requestKey ? loaded : null;
  const data = current?.data;
  const historyPath = params.size ? "/my-work?" + params : "/my-work";
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-6">
      {workId ? (
        <>
          <Link to={historyPath} className="choice-pill">← {t("nav.my-work")}</Link>
          <PageIntro
            title={data ? t("study." + data.subject) : t("work.review")}
            description={data && date.format(new Date(data.created_at))}
          >
            {data && <div className="mt-3"><BookmarkButton kind="review" target={workId} label={t("study." + data.subject) + " · " + date.format(new Date(data.created_at))} /></div>}
          </PageIntro>
        </>
      ) : (
        <>
          <PageIntro title={t("nav.my-work")} description={t("work.subtitle")} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="choice-pills" role="group" aria-label={t("work.filter")}>
              {["", ...subjects].map((value) => (
                <button key={value} type="button" className="choice-pill" aria-pressed={subject === value}
                  onClick={() => selectSubject(value)}>
                  {t(value ? "study." + value : "work.all")}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/my-work/progress" className="choice-pill">{t("progress.title")}</Link>
              <Link to="/my-work/mistakes" className="choice-pill">{t("mistakes.title")}</Link>
              <Link to={studyPath} className="gradient-btn rounded-xl px-4 py-2 text-sm">{t("revision.newProblem")}</Link>
            </div>
          </div>
        </>
      )}

      {!current && <p role="status">{t("common.loading")}</p>}
      {current?.error && <p role="alert">{t("work.loadError")}</p>}
      {workId && data && <><StudyPractice key={data.id} initialWork={data} /><PublishWork key={data.id} work={data} username={user.username} /></>}
      {!workId && data && (
        <>
          {!data.results.length && <p className="text-sm text-slate-600 dark:text-slate-300">
            {t(subject ? "work.emptySubject" : "work.empty")}
          </p>}
          <ul className="grid gap-3 lg:grid-cols-2">
            {data.results.map((work) => (
              <li key={work.id}>
                <Link to={"/my-work/" + work.id + (params.size ? "?" + params : "")}
                  className="block h-full space-y-2 rounded-2xl border border-slate-200 p-4 transition-colors hover:border-teal-500 dark:border-slate-800 dark:hover:border-teal-400">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <strong>{t("study." + work.subject)}</strong>
                    <time dateTime={work.created_at}>{date.format(new Date(work.created_at))}</time>
                  </div>
                  <p className="break-words font-semibold">{work.title || t("work.review")}</p>
                  <div className="flex flex-wrap gap-3 text-xs">
                    <span>{t("study.verdict." + work.verdict)}</span>
                    {work.revised_from && <span className="text-slate-600 dark:text-slate-300">{t("work.revised")}</span>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {(data.previous || data.next) && (
            <nav className="choice-pills" aria-label={t("nav.my-work")}>
              <button type="button" disabled={!data.previous} onClick={() => selectPage(page - 1)} className="choice-pill">
                {t("work.prevPage")}
              </button>
              <button type="button" disabled={!data.next} onClick={() => selectPage(page + 1)} className="choice-pill">
                {t("work.nextPage")}
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
