import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import SimilarStudyProblem from "../components/SimilarStudyProblem";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

function SubjectProgress({ progress }) {
  const { t } = useI18n();
  const subject = t("study." + progress.subject);
  const total = progress.fixed + progress.open;
  const mistakesPath = "/my-work/mistakes?subject=" + progress.subject;

  return (
    <article className="min-w-0 space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
      <h2 className="text-lg font-semibold">{subject}</h2>
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-xs text-slate-600 dark:text-slate-300">{t("mistakes.fixed")}</dt>
          <dd className="text-2xl font-bold tabular-nums">{progress.fixed}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600 dark:text-slate-300">{t("mistakes.open")}</dt>
          <dd className="text-2xl font-bold tabular-nums">{progress.open}</dd>
        </div>
      </dl>
      {total > 0 && (
        <progress aria-label={subject + " — " + t("mistakes.fixed")} max={total} value={progress.fixed}
          className="block h-2 w-full accent-teal-700 dark:accent-teal-400" />
      )}
      {progress.topics.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">{t("progress.topics")}</h3>
          <ul className="space-y-2 text-sm">
            {progress.topics.map((topic) => (
              <li key={topic.message} className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 break-words">{topic.message}</span>
                {topic.count > 1 && <span className="shrink-0 text-xs text-slate-600 dark:text-slate-300">×{topic.count}</span>}
              </li>
            ))}
          </ul>
          <Link to={mistakesPath + "&progress=open"} className="inline-block text-sm underline">
            {t("progress.openMistakes")}
          </Link>
        </div>
      ) : (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t(total ? "progress.allFixed" : "progress.noMistakes")}
        </p>
      )}
    </article>
  );
}

export default function StudyProgress() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const [result, setResult] = useState(null);
  const username = user?.username;

  useEffect(() => {
    if (!username) return;
    let active = true;
    api("/study/progress/")
      .then((data) => { if (active) setResult({ username, data }); })
      .catch(() => { if (active) setResult({ username, error: true }); });
    return () => { active = false; };
  }, [username]);

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  const current = result?.username === username ? result : null;
  const data = current?.data;
  const next = data?.next_mistake;
  const hasMistakes = data?.subjects.some((item) => item.fixed || item.open);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Link to="/my-work" className="choice-pill">← {t("nav.my-work")}</Link>
        <Link to="/my-work/mistakes" className="choice-pill">{t("mistakes.title")}</Link>
        <Link to="/my-work/training" className="choice-pill">{t("training.title")}</Link>
        <Link to="/achievements" className="choice-pill">{t("achievement.gallery")}</Link>
      </div>
      <PageIntro title={t("progress.title")} description={t("progress.subtitle")} />

      {!current && <p role="status">{t("common.loading")}</p>}
      {current?.error && <p role="alert">{t("progress.loadError")}</p>}
      {data && (
        <>
          <section className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 dark:border-teal-900 dark:bg-teal-950/40">
            <h2 className="text-lg font-semibold">{t(next ? "progress.next" : hasMistakes ? "progress.allFixed" : "progress.noMistakes")}</h2>
            {next ? (
              <>
                <p className="text-sm font-semibold">{t("study." + next.subject)}</p>
                <p className="whitespace-pre-wrap break-words text-sm">{next.message}</p>
                <SimilarStudyProblem key={next.id} workId={next.work} mistakeId={next.id} fromProgress />
              </>
            ) : (
              <Link to={hasMistakes ? "/my-work/mistakes?progress=fixed" : "/challenges?mode=study"} className="text-sm underline">
                {t(hasMistakes ? "progress.viewFixed" : "revision.newProblem")}
              </Link>
            )}
          </section>
          <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.subjects.map((item) => <SubjectProgress key={item.subject} progress={item} />)}
          </div>
        </>
      )}
    </div>
  );
}
