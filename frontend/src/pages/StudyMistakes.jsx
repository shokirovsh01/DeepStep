import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import SimilarStudyProblem from "../components/SimilarStudyProblem";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const subjects = ["algebra", "physics", "chemistry"];
const progressOptions = ["all", "open", "fixed"];

export default function StudyMistakes() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [result, setResult] = useState(null);
  const selectedSubject = params.get("subject");
  const selectedProgress = params.get("progress");
  const subject = subjects.includes(selectedSubject) ? selectedSubject : "";
  const progress = progressOptions.includes(selectedProgress) ? selectedProgress : "all";
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const query = new URLSearchParams({ progress, page: String(page) });
  if (subject) query.set("subject", subject);
  const path = "/study/mistakes/?" + query;
  const username = user?.username;
  const requestKey = username + ":" + path;

  useEffect(() => {
    if (!username) return;
    let active = true;
    api(path)
      .then((data) => { if (active) setResult({ key: requestKey, data }); })
      .catch(() => { if (active) setResult({ key: requestKey, error: true }); });
    return () => { active = false; };
  }, [path, requestKey, username]);

  function setFilter(nextSubject, nextProgress, nextPage = 1) {
    const next = new URLSearchParams();
    if (nextSubject) next.set("subject", nextSubject);
    if (nextProgress !== "all") next.set("progress", nextProgress);
    if (nextPage > 1) next.set("page", String(nextPage));
    setParams(next);
  }

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  const loaded = result?.key === requestKey ? result : null;
  const data = loaded?.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Link to="/my-work" className="choice-pill">← {t("nav.my-work")}</Link>
        <Link to="/my-work/progress" className="choice-pill">{t("progress.title")}</Link>
        <Link to="/my-work/training" className="choice-pill">{t("training.title")}</Link>
      </div>
      <PageIntro title={t("mistakes.title")} description={t("mistakes.subtitle")} />
      <div className="flex flex-wrap justify-between gap-3">
        <div className="choice-pills" role="group" aria-label={t("work.filter")}>
          {["", ...subjects].map((value) => (
            <button key={value} type="button" className="choice-pill" aria-pressed={subject === value}
              onClick={() => setFilter(value, progress)}>
              {t(value ? "study." + value : "work.all")}
            </button>
          ))}
        </div>
        <div className="choice-pills" role="group" aria-label={t("mistakes.filter")}>
          {progressOptions.map((value) => (
            <button key={value} type="button" className="choice-pill" aria-pressed={progress === value}
              onClick={() => setFilter(subject, value)}>
              {t("mistakes." + value)}
            </button>
          ))}
        </div>
      </div>

      {!loaded && <p role="status">{t("common.loading")}</p>}
      {loaded?.error && <p role="alert">{t("mistakes.loadError")}</p>}
      {data && (
        <>
          {!data.results.length && <p className="text-sm text-slate-600 dark:text-slate-300">
            {t(subject || progress !== "all" ? "mistakes.emptyFilter" : "mistakes.empty")}
          </p>}
          <ul className="grid items-start gap-3 lg:grid-cols-2">
            {data.results.map((mistake) => (
              <li key={mistake.id} className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <strong>{t("study." + mistake.subject)}</strong>
                  <span className={"rounded-full px-2 py-1 font-semibold " + (mistake.fixed_by
                    ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                    : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200")}>
                    {t(mistake.fixed_by ? "mistakes.fixed" : "mistakes.open")}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm font-medium">{mistake.message}</p>
                <div className="flex flex-wrap gap-3 text-sm">
                  <Link to={"/my-work/" + mistake.work} className="underline">{t("mistakes.original")}</Link>
                  {mistake.fixed_by && (
                    <Link to={"/my-work/" + mistake.fixed_by} className="underline">{t("mistakes.fixedWork")}</Link>
                  )}
                </div>
                <SimilarStudyProblem workId={mistake.work} mistakeId={mistake.id} />
              </li>
            ))}
          </ul>
          {(data.previous || data.next) && (
            <nav className="choice-pills" aria-label={t("mistakes.title")}>
              <button type="button" disabled={!data.previous} onClick={() => setFilter(subject, progress, page - 1)}
                className="choice-pill">{t("work.prevPage")}</button>
              <button type="button" disabled={!data.next} onClick={() => setFilter(subject, progress, page + 1)}
                className="choice-pill">{t("work.nextPage")}</button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
