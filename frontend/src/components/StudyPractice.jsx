import TaskDraft from "./TaskDraft";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import LearningIcon from "./LearningIcon";
import RevisionComparison, { SolutionPhoto } from "./RevisionComparison";
import SimilarStudyProblem from "./SimilarStudyProblem";
import LessonLink from "./LessonLink";

const subjects = ["algebra", "physics", "chemistry"];
const inputStyle = "block w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950";
const blank = { task: "", solution: "", task_photo: null, solution_photo: null };

function savedAttempt(record) {
  if (!record) return null;
  const photo = (kind) => record["has_" + kind + "_photo"]
    ? { path: "/study/works/" + record.id + "/photos/" + kind + "/" }
    : null;
  return {
    id: record.id,
    feedback: record.feedback,
    work: {
      task: record.task,
      solution: record.solution,
      task_photo: photo("task"),
      solution_photo: photo("solution"),
    },
  };
}

function hasSolution(work) {
  return Boolean(work.solution.trim() || work.solution_photo);
}

function viewOf(attempt) {
  const photo = attempt.work.solution_photo;
  return {
    text: attempt.work.solution,
    summary: attempt.feedback.summary,
    photo: photo ? <SolutionPhoto path={photo.path} file={photo.path ? undefined : photo} /> : null,
  };
}

export default function StudyPractice({ initialWork, initialExercise, trainingPath, onReviewed, onReviewing }) {
  const { lang, t } = useI18n();
  const { user, loading } = useAuth();
  const [subject, setSubject] = useState(initialWork?.subject || initialExercise?.subject || "algebra");
  const [draft, setDraft] = useState(() => savedAttempt(initialWork)?.work || {
    ...blank, task: initialExercise?.task || "",
  });
  const [completed, setCompleted] = useState(() => savedAttempt(initialWork));
  const [baseline, setBaseline] = useState(() => savedAttempt(initialWork?.previous));
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const practiceHeading = useRef(null);
  const solutionEditor = useRef(null);
  const restoreComparison = useRef(null);
  const result = completed?.feedback;
  const exerciseReturn = initialExercise?.fromProgress
    ? { path: "/my-work/progress", label: "progress.back" }
    : initialExercise?.mistakeId
      ? { path: "/my-work/mistakes", label: "mistakes.back" }
      : { path: "/my-work/" + initialExercise?.sourceId, label: "practice.original" };

  useEffect(() => {
    if (!initialExercise || trainingPath) return;
    const frame = requestAnimationFrame(() => {
      practiceHeading.current?.focus({ preventScroll: true });
      practiceHeading.current?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [initialExercise, trainingPath]);

  function updateField(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function selectSubject(option) {
    if (option === subject) return;
    setSubject(option);
    setCompleted(null);
    setBaseline(null);
    setError("");
  }

  function editSolution() {
    restoreComparison.current = baseline;
    setBaseline(completed);
    setDraft(completed.work);
    setCompleted(null);
    setFileKey((key) => key + 1);
    setError("");
    solutionEditor.current?.focus({ preventScroll: true });
    solutionEditor.current?.scrollIntoView({ block: "center" });
  }

  function cancelRevision() {
    setDraft(baseline.work);
    setCompleted(baseline);
    setBaseline(restoreComparison.current);
    restoreComparison.current = null;
    setFileKey((key) => key + 1);
    setError("");
  }

  function newProblem() {
    setDraft(blank);
    setCompleted(null);
    setBaseline(null);
    restoreComparison.current = null;
    setFileKey((key) => key + 1);
    setError("");
  }

  async function review(event) {
    event.preventDefault();
    if (busy) return;
    const work = draft;
    if (!hasSolution(work) && initialExercise) {
      setError("practiceSolutionRequired");
      return;
    }
    if (!hasSolution(work) && (baseline || (!work.task.trim() && !work.task_photo))) {
      setError("empty");
      return;
    }

    const body = new FormData();
    body.set("subject", subject);
    body.set("locale", lang);
    if (!baseline && initialExercise?.practice_token) {
      body.set("practice_token", initialExercise.practice_token);
    }
    if (baseline) {
      body.set("revised_from", baseline.id);
      if (work.solution_photo && work.solution_photo === baseline.work.solution_photo) {
        body.set("keep_solution_photo", "true");
      }
    }
    for (const [field, value] of Object.entries(work)) {
      if (!value || (baseline && field.startsWith("task"))) continue;
      if (field === "solution_photo" && body.has("keep_solution_photo")) continue;
      if (field.endsWith("_photo") && value.size > 5 * 1024 * 1024) {
        setError("invalidPhoto");
        return;
      }
      body.set(field, value);
    }

    setBusy(true);
    onReviewing?.(true);
    setCompleted(null);
    setError("");
    try {
      const { id, ...feedback } = await api(trainingPath || "/study/review/", { method: "POST", body });
      setCompleted({ id, work, feedback });
      restoreComparison.current = null;
      onReviewed?.();
    } catch (failure) {
      if (failure.data?.code === "training_step_changed") setError("trainingStepChanged");
      else if (failure.data?.practice_token) setError("practiceUnavailable");
      else if (failure.data?.code === "study_not_configured") setError("notConfigured");
      else if (failure.data?.code === "study_unavailable") setError("unavailable");
      else if (failure.data?.task_photo || failure.data?.solution_photo || failure.data?.previous_solution_photo) setError("invalidPhoto");
      else setError("error");
    } finally {
      setBusy(false);
      onReviewing?.(false);
    }
  }

  const editing = Boolean(baseline && !completed);
  const viewingSaved = Boolean((initialWork || trainingPath) && completed);
  const comparing = Boolean(baseline && result && hasSolution(baseline.work));
  const changes = comparing ? [...(result.changes || [])]
    .sort((first, second) => first.issue_index - second.issue_index)
    .map((item) => ({
      id: item.issue_index,
      status: item.status,
      title: baseline.feedback.improvements[item.issue_index],
      explanation: item.explanation,
    })) : null;

  return (
    <section className="max-w-4xl space-y-5">
      {initialExercise && !trainingPath && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 ref={practiceHeading} tabIndex={-1} className="text-xl font-bold">
              {t(initialExercise.mistakeId ? "mistakes.exercise" : "practice.similar")}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t("study." + subject)}</p>
          </div>
          <Link to={exerciseReturn.path} className="text-sm font-semibold underline">
            {t(exerciseReturn.label)}
          </Link>
        </div>
      )}
      {!initialWork && !initialExercise && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm text-slate-600 dark:text-slate-300">{t("study.instructions")}</p>
          {user && <Link to="/my-work" className="text-sm font-semibold underline">{t("nav.my-work")}</Link>}
        </div>
      )}
      {!initialWork && !initialExercise && <div className="choice-pills">
        {subjects.map((option) => (
          <button
            key={option}
            type="button"
            disabled={busy || editing}
            aria-pressed={option === subject}
            onClick={() => selectSubject(option)}
            className="choice-pill subject-pill"
          >
            <LearningIcon name={option} bare />{t("study." + option)}
          </button>
        ))}
      </div>}

      {!initialWork && !initialExercise && <details key={subject} className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <summary className="cursor-pointer text-sm font-semibold">{t("study.example")}</summary>
        <p className="text-sm font-medium">{t("study." + subject + "Example")}</p>
        <p className="whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
          {t("study." + subject + "Worked")}
        </p>
      </details>}

      {loading && <p role="status">{t("common.loading")}</p>}
      {!user && !loading && (
        <Link to="/login" className="text-sm font-semibold text-indigo-700 underline dark:text-indigo-300">
          {t("study.signIn")}
        </Link>
      )}

      {user && (
        <form onSubmit={review} className="space-y-4">
          {!viewingSaved && <TaskDraft target={"study-" + subject + (initialWork?.id ? "-" + initialWork.id : "")}
            onUse={(text, board, strokes) => {
              if (text.trim()) updateField("solution", text.slice(0, 8000));
              if (strokes) board.toBlob((blob) => {
                if (blob) updateField("solution_photo", new File([blob], "draft.png", { type: "image/png" }));
              });
            }} />}
          {editing && <h3 className="font-semibold">{t("revision.editing")}</h3>}
          <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
            {["task", "solution"].map((field) => {
              const photoField = field + "_photo";
              const fixed = viewingSaved || (field === "task" && Boolean(baseline || initialExercise));
              const photo = draft[photoField];
              return (
                <div key={field} className="space-y-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                  <label htmlFor={"study-" + field} className="text-sm font-semibold">{t("study." + field)}</label>
                  <textarea
                    id={"study-" + field}
                    ref={field === "solution" ? solutionEditor : undefined}
                    value={draft[field]}
                    onChange={(event) => updateField(field, event.target.value)}
                    readOnly={fixed}
                    rows={4}
                    maxLength={8000}
                    className={inputStyle}
                  />
                  {!fixed && (
                    <label className="block text-sm text-slate-600 dark:text-slate-300">
                      {t("study." + field + "Photo")}
                      <input
                        key={fileKey}
                        name={photoField}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => updateField(photoField, event.target.files[0] || null)}
                        className="mt-1 block max-w-full text-xs"
                      />
                    </label>
                  )}
                  {photo?.path && <SolutionPhoto path={photo.path} alt={t("study." + field + "Photo")} />}
                  {photo && (
                    <div className="flex flex-wrap items-center gap-2 break-all text-xs">
                      <span>{photo.name || t("work.savedPhoto")}</span>
                      {!fixed && (
                        <button type="button" onClick={() => {
                          updateField(photoField, null);
                          setFileKey((key) => key + 1);
                        }} className="underline">{t("revision.removePhoto")}</button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </fieldset>
          {!viewingSaved && (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-400">{t("study.photoInfo")}</p>
              <button type="submit" disabled={busy} className="gradient-btn rounded-xl px-5 py-2.5 text-sm disabled:opacity-50">
                {t(busy ? "study.reviewing" : baseline ? "revision.submit" : "study.review")}
              </button>
            </>
          )}
          {editing && (
            <button type="button" disabled={busy} onClick={cancelRevision} className="ml-3 text-sm underline disabled:opacity-50">
              {t("games.cancel")}
            </button>
          )}
        </form>
      )}

      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{t("study." + error)}</p>}
      {user && result && (
        <div className="space-y-4 rounded-2xl border border-indigo-200 p-5 dark:border-indigo-900" aria-live="polite">
          <div className="space-y-1">
            <h3 className="font-semibold text-indigo-800 dark:text-indigo-300">{t("study.verdict." + result.verdict)}</h3>
            <p className="whitespace-pre-wrap text-sm">{result.summary}</p>
          </div>
          {["steps", "improvements"].map((field) => result[field].length > 0 && (
            <div key={field}>
              <h4 className="text-sm font-semibold">{t("study." + field)}</h4>
              <ol className="ml-5 list-decimal space-y-1 text-sm">
                {result[field].map((item, index) => <li key={index} className="whitespace-pre-wrap">{item}</li>)}
              </ol>
            </div>
          ))}
          {["partial", "incorrect"].includes(result.verdict) && <LessonLink subject={subject}
            details={[...result.improvements, completed.work.task, result.summary].join(" ")} />}
          {comparing && <RevisionComparison before={viewOf(baseline)} after={viewOf(completed)} changes={changes} />}
          {!trainingPath && <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={editSolution}
              className="rounded-lg border border-indigo-400 px-3 py-2 text-sm font-semibold text-indigo-800 dark:text-indigo-200"
            >
              {t(hasSolution(completed.work) ? "revision.edit" : "work.addSolution")}
            </button>
            {initialWork || initialExercise ? (
              <Link to="/challenges?mode=study" className="choice-pill">{t("revision.newProblem")}</Link>
            ) : (
              <button type="button" onClick={newProblem} className="choice-pill">{t("revision.newProblem")}</button>
            )}
            {completed.id !== initialWork?.id && (
              <Link to={"/my-work/" + completed.id} className="choice-pill">{t("work.saved")}</Link>
            )}
          </div>}
          {!trainingPath && <SimilarStudyProblem key={completed.id} workId={completed.id} />}
        </div>
      )}
    </section>
  );
}
