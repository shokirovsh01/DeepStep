import {reducedMotionQuery} from "../motion";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SaveMistakes from "./SaveMistakes";
import ReportQuestion from "./ReportQuestion";
import LessonLink from "./LessonLink";
import LearningIcon from "./LearningIcon";
import { api } from "../api/client";
import { useI18n } from "../context/useI18n";
import { useAuth } from "../context/useAuth";

const letters = ["A", "B", "C", "D"];
const categoryGroups = ["all", "school", "university", "sport", "programming", "other"];
function loadDeck(key, fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved?.seen) && Array.isArray(saved.last)) return saved;
  } catch {
    // Keep sampling from the in-memory deck if browser storage is disabled.
  }
  return fallback || { seen: [], last: [] };
}

function optionStyle(index, selected, review) {
  if (review?.correct_index === index) {
    return "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40";
  }
  if (selected === index) {
    return review
      ? "border-rose-400 bg-rose-50 dark:bg-rose-950/40"
      : "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50";
  }
  return "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950/30";
}

function QuizHistory({ revision, busy, retry }) {
  const { lang, t } = useI18n();
  const [attempts, setAttempts] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    api("/challenges/quiz/history/list/")
      .then((items) => {
        if (!active) return;
        setAttempts(items);
        setError(false);
      })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [revision]);

  return (
    <details className="rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-800">
      <summary className="cursor-pointer text-sm font-semibold">{t("quiz.history")}</summary>
      {error && <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">{t("quiz.historyError")}</p>}
      {!attempts && !error && <p className="mt-2 text-sm">{t("common.loading")}</p>}
      {attempts?.length === 0 && <p className="mt-2 text-sm">{t("quiz.historyEmpty")}</p>}
      {Boolean(attempts?.length) && (
        <ul className="mt-2 max-h-72 divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
          {attempts.map((attempt) => (
            <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div>
                <p className="font-semibold">{attempt.category.name} · {attempt.score} / {attempt.total}{attempt.xp_earned > 0 ? " · +" + attempt.xp_earned + " XP" : ""}</p>
                <time dateTime={attempt.created_at} className="text-xs text-slate-600 dark:text-slate-400">
                  {new Date(attempt.created_at).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" })}
                </time>
              </div>
              {attempt.retry_token && (
                <button type="button" disabled={busy} onClick={() => retry(attempt.category, attempt.retry_token)} className="text-sm font-semibold text-indigo-700 hover:underline disabled:opacity-50 dark:text-indigo-300">
                  {t("quiz.retry")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

export default function QuizPractice() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const [categories, setCategories] = useState(null);
  const [categoryGroup, setCategoryGroup] = useState("all");
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get("subject") || "");
  const [category, setCategory] = useState(null);
  const [round, setRound] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  const decks = useRef(new Map());
  const form = useRef(null);

  useEffect(() => {
    let active = true;
    api("/challenges/quiz/categories/", { auth: false })
      .then((data) => { if (active) setCategories(data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (round) {
      const reduceMotion = reducedMotionQuery().matches;
      form.current?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
    }
  }, [round]);

  async function startRound(nextCategory, retryToken) {
    setCategory(nextCategory);
    setRound(null);
    setAnswers({});
    setResult(null);
    setError(false);
    setBusy(true);
    const key = "deepstep-quiz:" + (user?.username || "guest") + ":" + nextCategory.slug;

    async function draw() {
      const params = new URLSearchParams();
      const deck = loadDeck(key, decks.current.get(key));
      if (retryToken) {
        params.set("retry", retryToken);
      } else {
        if (deck.seen.length) params.set("seen", deck.seen.join(","));
        for (const id of deck.last) params.append("previous", id);
      }

      const data = await api("/challenges/quiz/" + nextCategory.slug + "/?" + params, { auth: false });
      if (!retryToken) {
        const last = data.questions.map((question) => question.id);
        const seen = data.reset_seen ? last : [...new Set([...deck.seen, ...last])];
        const update = { seen, last };
        decks.current.set(key, update);
        try { localStorage.setItem(key, JSON.stringify(update)); } catch { /* Storage is optional. */ }
      }
      return data;
    }

    try {
      const data = !retryToken && navigator.locks ? await navigator.locks.request(key, draw) : await draw();
      setRound({ ...data, isRetry: Boolean(retryToken) });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function checkAnswers(event) {
    event.preventDefault();
    if (!round || busy || result || Object.keys(answers).length !== round.questions.length) return;
    setError(false);
    setBusy(true);
    try {
      const graded = await api("/challenges/quiz/" + category.slug + "/", {
        method: "POST",
        body: {
          round_token: round.round_token,
          answers: round.questions.map((question) => answers[question.id]),
        },
      });
      setResult(graded);
      setHistoryRevision((current) => current + 1);
      if (graded.xp_earned > 0 && user) {
        api("/users/me/")
          .then((profile) => setUser((current) => current?.username === profile.username ? profile : current))
          .catch(() => {});
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const total = round?.questions.length || 0;
  const answered = Object.keys(answers).length;
  const term = search.trim().toLowerCase();
  const availableGroups = new Set(categories?.map((item) => item.quiz_group));
  const visibleCategories = categories?.filter((item) =>
    (categoryGroup === "all" || categoryGroup === item.quiz_group) &&
    (item.name.toLowerCase().includes(term) || item.slug.includes(term))
  );

  return (
    <section className="space-y-5">
      <div className="quiz-catalog space-y-2">
        <h2 className="text-lg font-semibold">{t("quiz.category")}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t("quiz.instructions")}</p>
        <p className="text-xs text-slate-600 dark:text-slate-400">{t("quiz.xpRules")}</p>
        {Boolean(categories?.length) && <div className="catalog-toolbar">
          <div className="choice-pills" role="group" aria-label={t("quiz.groupLabel")}>
            {categoryGroups.filter((group) => group === "all" || availableGroups.has(group)).map((group) => (
              <button type="button" key={group} className="choice-pill subject-pill" aria-pressed={categoryGroup === group}
                onClick={() => setCategoryGroup(group)}><LearningIcon name={group} bare />{t("quiz.group." + group)}</button>
            ))}
          </div>
          <div className="catalog-search">
            <LearningIcon name="search" bare />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
              aria-label={t("quiz.findCategory")} placeholder={t("quiz.findCategory")} />
          </div>
        </div>}
        {Boolean(categories?.length) && visibleCategories.length === 0 && <p role="status">{t("quiz.noMatches")}</p>}
        <div className="topic-grid">
          {visibleCategories?.map((option) => {
            return (
              <button
                key={option.slug}
                type="button"
                disabled={busy}
                onClick={() => startRound(option)}
                aria-pressed={category?.slug === option.slug}
                className="topic-card"
              >
                <LearningIcon name={option.slug} />
                <span className="topic-copy min-w-0">
                  <span className="topic-name">{option.name}</span>
                  <span className="topic-count">{t("learning.bankCount")} {option.question_count}</span>
                </span>
                <span className="topic-arrow" aria-hidden="true"><LearningIcon name="arrow" bare /></span>
              </button>
            );
          })}
        </div>
      </div>

      {((!categories && !error) || (busy && !round)) && (
        <p role="status" className="text-sm text-slate-600 dark:text-slate-400">{t("quiz.loading")}</p>
      )}
      {categories?.length === 0 && <p className="text-sm">{t("quiz.empty")}</p>}
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{t("quiz.error")}</p>}

      {user && (
        <QuizHistory key={user.username} revision={historyRevision} busy={busy} retry={startRound} />
      )}

      {round && (
        <form ref={form} className="max-w-4xl scroll-mt-24 space-y-4" onSubmit={checkAnswers}>
          {round.isRetry && <h2 className="text-lg font-semibold">{t("quiz.retryTitle")}</h2>}
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            {t("quiz.answered")} {answered} / {total}
          </p>
          {round.questions.map((question, index) => {
            const selected = answers[question.id];
            const review = result?.feedback[index];
            return (
              <div key={question.id}>
              <fieldset
                disabled={busy || Boolean(result)}
                className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5"
              >
                <legend className="px-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  {t("quiz.question")} {index + 1}
                  <span className="sr-only">. {question.prompt}</span>
                </legend>
                <p aria-hidden="true" className="whitespace-pre-wrap text-base font-semibold">{question.prompt}</p>
                {question.verified && <p className="text-xs text-emerald-700 dark:text-emerald-300">Проверено преподавателем</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                  {question.options.map((text, optionIndex) => (
                    <label
                      key={optionIndex}
                      className={"flex min-w-0 items-start gap-2 rounded-xl border px-3 py-2 text-sm has-focus-visible:ring-2 has-focus-visible:ring-indigo-500 " + optionStyle(optionIndex, selected, review)}
                    >
                      <input
                        type="radio"
                        className="sr-only"
                        name={"question-" + question.id}
                        value={optionIndex}
                        checked={selected === optionIndex}
                        onChange={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))}
                      />
                      <span aria-hidden="true" className="w-4 shrink-0 font-semibold">{letters[optionIndex]}</span>
                      <span className="min-w-0 break-words">
                        {text}
                        {review?.correct_index === optionIndex && (
                          <span className="block text-xs font-medium">{t("quiz.correct")}</span>
                        )}
                        {review && selected === optionIndex && !review.is_correct && (
                          <span className="block text-xs font-medium">{t("quiz.yours")}</span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
                {review && (
                  <p className="rounded-xl bg-white p-3 text-sm text-slate-700 dark:bg-slate-950/70 dark:text-slate-300">
                    {review.explanation}
                  </p>
                )}
                {review && !review.is_correct && <LessonLink subject={category?.slug} details={review.explanation} />}
              </fieldset>
              <ReportQuestion source={{ question_id: question.id }} />
              </div>
            );
          })}

          {result && (
            <div className="space-y-3 rounded-xl bg-indigo-50 p-4 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100">
              <p role="status" className="font-semibold">{t("quiz.score")} {result.score} / {result.total}</p>
              {result.retry_token && <SaveMistakes key={result.attempt_id} attemptId={result.attempt_id} />}
              {user && result.retry_token && <Link className="text-sm underline" to="/review-cards">{t("nav.review-cards")}</Link>}
              {result.xp_earned > 0 && <p role="status" className="earned74">✦ +{result.xp_earned} XP</p>}
              {user && result.score > 0 && result.xp_earned === 0 && (
                <p className="text-sm">{t("quiz.xpAlready")}</p>
              )}
              {!user && <Link to="/login" className="text-sm underline">{t("quiz.xpSignIn")}</Link>}
              {result.recommendation && (
                <div>
                  <p className="text-xs font-medium">{t("quiz.related")}</p>
                  <Link to={"/challenges/" + result.recommendation.slug} className="text-sm font-semibold underline decoration-indigo-400 underline-offset-2">
                    {result.recommendation.title}
                  </Link>
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            {!result && (
              <button type="submit" disabled={busy || answered !== total} className="gradient-btn rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50">
                {t(busy ? "quiz.checking" : "quiz.check")}
              </button>
            )}
            {result?.retry_token && (
              <button type="button" disabled={busy} onClick={() => startRound(category, result.retry_token)} className="gradient-btn rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50">
                {t("quiz.retry")}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => startRound(category)}
              className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold hover:border-indigo-400 disabled:opacity-50 dark:border-slate-700"
            >
              {t("quiz.newRound")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
