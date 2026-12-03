import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useI18n } from "../context/useI18n";

export default function SimilarStudyProblem({ workId, mistakeId, fromProgress = false }) {
  const { lang, t } = useI18n();
  const [exercise, setExercise] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const action = fromProgress ? "progress.start" : mistakeId ? "mistakes.practice" : "practice.similar";

  async function generate() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const data = await api("/study/works/" + workId + "/similar/", {
        method: "POST",
        body: mistakeId ? { locale: lang, mistake_id: mistakeId } : { locale: lang },
      });
      setExercise({ ...data, sourceId: workId, mistakeId, fromProgress });
    } catch (failure) {
      if (failure.data?.code === "study_similar_no_topic") setError("practice.noTopic");
      else if (failure.data?.code === "study_not_configured") setError("study.notConfigured");
      else if (failure.status === 429) setError("practice.limit");
      else setError("practice.error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
      {exercise ? (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">{t(mistakeId ? "mistakes.exercise" : "practice.similar")}</h4>
          <p className="whitespace-pre-wrap break-words text-sm">{exercise.task}</p>
          <Link to="/challenges?mode=study" state={{ exercise }} className="gradient-btn inline-block rounded-lg px-3 py-2 text-sm">
            {t("practice.solve")}
          </Link>
        </div>
      ) : (
        <button type="button" onClick={generate} disabled={loading}
          className={fromProgress ? "gradient-btn rounded-lg px-3 py-2 text-sm disabled:opacity-50" : "choice-pill"}>
          {t(loading ? "practice.loading" : action)}
        </button>
      )}
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{t(error)}</p>}
    </div>
  );
}
