import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import StudyPractice from "../components/StudyPractice";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const apiPath = "/study/trainings/";
const pagePath = "/my-work/training";

function Summary({ data }) {
  const { t } = useI18n();
  return (
    <div className="max-w-4xl space-y-4">
      <h2 className="text-xl font-semibold">{t("training.results")}</h2>
      <dl className="grid grid-cols-3 gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        {[["answered", "training.answered"], ["correct", "training.correct"], ["skipped", "training.skipped"]].map(([key, label]) => (
          <div key={key}>
            <dt className="text-xs text-slate-600 dark:text-slate-300">{t(label)}</dt>
            <dd className="text-2xl font-bold tabular-nums">{data[key]}</dd>
          </div>
        ))}
      </dl>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {[["fixed", "mistakes.fixed", "training.noFixes"], ["remaining", "progress.topics", "training.nothingLeft"]].map(([key, label, empty]) => (
          <section key={key} className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <h3 className="font-semibold">{t(label)}</h3>
            {data[key].length ? (
              <ul className="space-y-3">
                {data[key].map((mistake) => (
                  <li key={mistake.id}>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t("study." + mistake.subject)}</p>
                    <Link to={"/my-work/" + (key === "fixed" ? mistake.fixed_by : mistake.work)} className="break-words text-sm underline">
                      {mistake.message}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-600 dark:text-slate-300">{t(empty)}</p>}
          </section>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to="/my-work/progress" className="choice-pill">{t("progress.title")}</Link>
        <Link to={pagePath} className="choice-pill">{t("training.new")}</Link>
      </div>
    </div>
  );
}

export default function StudyTraining() {
  const { user, loading } = useAuth();
  const { lang, t } = useI18n();
  const { trainingId } = useParams();
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState(null);
  const [busy, setBusy] = useState("");
  const [checking, setChecking] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState("");
  const username = user?.username;
  const path = trainingId ? apiPath + encodeURIComponent(trainingId) + "/" : apiPath;
  const key = username + ":" + path;

  useEffect(() => {
    if (!username) return;
    let active = true;
    api(path)
      .then((data) => { if (active) setLoaded({ key, data }); })
      .catch(() => { if (active) setLoaded({ key, error: true }); });
    return () => { active = false; };
  }, [key, path, username]);

  const current = loaded?.key === key ? loaded : null;
  const data = current?.data;
  const step = trainingId ? data?.current : null;
  const stepPath = step ? path + "steps/" + step.id + "/" : "";

  function showState(next) {
    setLoaded({ key, data: next });
    setReviewed(false);
  }

  async function perform(action, work, onSuccess) {
    if (busy || checking) return;
    setBusy(action);
    setError("");
    try {
      onSuccess(await work());
    } catch (failure) {
      if (failure.data?.code === "training_no_mistakes") setError("training.empty");
      else if (failure.data?.code === "study_not_configured") setError("study.notConfigured");
      else if (failure.data?.code === "study_similar_no_topic") setError("practice.noTopic");
      else if (failure.data?.code === "training_step_changed") setError("training.changed");
      else if (failure.status === 429) setError("practice.limit");
      else setError(action === "prepare" ? "practice.error" : "training.error");
    } finally {
      setBusy("");
    }
  }

  function start(size) {
    perform("start", () => api(apiPath, { method: "POST", body: { size } }),
      (training) => navigate(pagePath + "/" + training.id));
  }

  function advance() {
    perform("next", () => api(path), showState);
  }

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="space-y-6">
      <Link to="/my-work/progress" className="choice-pill">← {t("progress.title")}</Link>
      <PageIntro title={t("training.title")} description={t("training.subtitle")} />
      {!current && <p role="status">{t("common.loading")}</p>}
      {current?.error && <p role="alert">{t("training.error")}</p>}
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{t(error)}</p>}
      {error === "training.changed" && (
        <button type="button" onClick={advance} disabled={Boolean(busy)} className="choice-pill">{t("training.refresh")}</button>
      )}

      {!trainingId && data && (
        <section className="max-w-xl space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          {data.active_id ? (
            <Link to={pagePath + "/" + data.active_id} className="gradient-btn inline-block rounded-xl px-4 py-2 text-sm">
              {t("training.resume")}
            </Link>
          ) : data.can_start ? (
            <>
              <h2 className="font-semibold">{t("training.chooseSize")}</h2>
              <div className="choice-pills">
                {[3, 5].map((size) => (
                  <button key={size} type="button" disabled={Boolean(busy)} onClick={() => start(size)} className="choice-pill">
                    {t("training.size" + size)}
                  </button>
                ))}
              </div>
            </>
          ) : <p>{t("training.empty")}</p>}
        </section>
      )}

      {step && (
        <div className="max-w-4xl space-y-4">
          <section className="space-y-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <h2 className="text-lg font-semibold">{t("training.task")} {step.position} / {data.total}</h2>
            <progress aria-label={t("training.title")} value={data.done + Number(reviewed)} max={data.total}
              className="block h-2 w-full accent-teal-700 dark:accent-teal-400" />
            <p className="text-sm font-semibold">{t("study." + step.subject)}</p>
            <p className="whitespace-pre-wrap break-words text-sm">{step.topic}</p>
          </section>
          {step.task ? (
            <StudyPractice key={step.id} initialExercise={step} trainingPath={stepPath + "answer/"}
              onReviewed={() => setReviewed(true)} onReviewing={setChecking} />
          ) : (
            <button type="button" disabled={Boolean(busy)} className="gradient-btn rounded-xl px-4 py-2 text-sm disabled:opacity-50"
              onClick={() => perform("prepare", () => api(stepPath + "exercise/", {
                method: "POST", body: { locale: lang },
              }), showState)}>
              {t(busy === "prepare" ? "practice.loading" : "training.prepare")}
            </button>
          )}
          {reviewed ? (
            <button type="button" disabled={Boolean(busy)} onClick={advance} className="gradient-btn rounded-xl px-4 py-2 text-sm">
              {t(step.position === data.total ? "training.seeResults" : "training.next")}
            </button>
          ) : (
            <button type="button" disabled={Boolean(busy) || checking} className="choice-pill"
              onClick={() => perform("skip", () => api(stepPath + "skip/", { method: "POST" }), showState)}>
              {t("training.skip")}
            </button>
          )}
        </div>
      )}
      {data?.summary && <Summary data={data.summary} />}
    </div>
  );
}
