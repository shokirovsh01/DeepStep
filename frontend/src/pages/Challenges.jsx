import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import Dropdown from "../components/Dropdown";
import LearningIcon from "../components/LearningIcon";
import QuizPractice from "../components/QuizPractice";
import StudyPractice from "../components/StudyPractice";
import { api } from "../api/client";
import { useI18n } from "../context/useI18n";

const DIFFICULTIES = ["easy", "medium", "hard"];

function getDifficultyBadge(diff) {
  switch (diff?.toLowerCase()) {
    case "easy":
      return "bg-emerald-950/80 text-emerald-300 border-emerald-800/80 shadow-emerald-950/50";
    case "medium":
      return "bg-amber-950/80 text-amber-300 border-amber-800/80 shadow-amber-950/50";
    case "hard":
      return "bg-rose-950/80 text-rose-300 border-rose-800/80 shadow-rose-950/50";
    default:
      return "bg-slate-800/80 text-slate-300 border-slate-700";
  }
}

export default function Challenges() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const { key, state } = useLocation();
  const exercise = state?.exercise;
  const selected = params.get("mode");
  const mode = selected === "written" || selected === "study" ? selected : "quiz";
  const modes = [
    { id: "quiz", to: "/challenges", name: "quiz.mode" },
    { id: "written", to: "/challenges?mode=written", name: "quiz.written" },
    { id: "study", to: "/challenges?mode=study", name: "study.mode" },
    { id: "aiQuiz", to: "/ai-quiz", name: "generate.title" },
    { id: "exam", to: "/exam", name: "exam.title" },
    { id: "shared", to: "/shared-quizzes", name: "shared.title" },
  ];

  return (
    <div className="challenge-page mx-auto max-w-6xl space-y-6">
      <header className="learning-header challenge-hero"><h1>{t("challenges.title")}</h1></header>
      <nav className="learning-modes" aria-label={t("challenges.title")}>
        {modes.map((item) => (
          <Link key={item.id} to={item.to} className="learning-mode" aria-current={mode === item.id ? "page" : undefined}>
            <LearningIcon name={item.id} />
            <span>{t(item.name)}</span>
          </Link>
        ))}
      </nav>
      <div key={mode} className="mode-enter">
        {mode === "study" ? <StudyPractice key={exercise ? key : "study"} initialExercise={exercise} /> : mode === "written" ? <WrittenChallenges /> : <QuizPractice />}
      </div>
    </div>
  );
}

function WrittenChallenges() {
  const { t } = useI18n();
  const [challenges, setChallenges] = useState([]);
  const [categories, setCategories] = useState([]);
  const [difficulty, setDifficulty] = useState("");
  const [skill, setSkill] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api("/skills/")
      .then(setCategories)
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (difficulty) params.set("difficulty", difficulty);
    if (skill) params.set("skill", skill);
    const query = params.toString();

    let active = true;
    api(`/challenges/${query ? `?${query}` : ""}`)
      .then((items) => { if (active) setChallenges(items); })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [difficulty, skill]);

  const skills = categories.flatMap((category) => category.skills || []);

  return (
    <div className="space-y-8">
      {error && (
        <div className="p-4 rounded-2xl bg-rose-950/60 border border-rose-900/60 text-sm text-rose-300 font-semibold">
          {error}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl glass-panel">
        <div className="flex flex-wrap items-center gap-3">
          <Dropdown
            label={t("challenges.anyDifficulty")}
            value={difficulty}
            onChange={setDifficulty}
            options={[
              { value: "", label: t("challenges.anyDifficulty") },
              ...DIFFICULTIES.map((value) => ({ value, label: t("challenges.level." + value) })),
            ]}
            className="select-inline"
          />
          <Dropdown
            label={t("challenges.anySkill")}
            value={skill}
            onChange={setSkill}
            options={[
              { value: "", label: t("challenges.anySkill") },
              ...skills.map((item) => ({ value: item.slug, label: item.title })),
            ]}
            className="select-inline"
          />

          {(difficulty || skill) && (
            <button
              onClick={() => {
                setDifficulty("");
                setSkill("");
              }}
              className="text-xs font-bold text-indigo-400 hover:text-indigo-300 transition-colors px-2 py-1"
            >
              {t("challenges.resetFilters")}
            </button>
          )}
        </div>

        <div className="text-xs font-bold text-slate-400">
          {t("challenges.results")} <span className="text-indigo-400 font-extrabold">{challenges.length}</span>
        </div>
      </div>

      {/* Challenges Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {challenges.map((challenge) => (
          <Link
            key={challenge.id}
            to={`/challenges/${challenge.slug}`}
            className="group flex flex-col justify-between p-6 rounded-3xl glass-panel glass-panel-hover"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-bold text-lg text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  {challenge.title}
                </h3>
                <span
                  className={`shrink-0 px-3 py-1 text-xs font-extrabold rounded-full border shadow-sm ${getDifficultyBadge(
                    challenge.difficulty,
                  )}`}
                >
                  {t("challenges.level." + challenge.difficulty)}
                </span>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(challenge.skills || []).map((item) => (
                  <span
                    key={item.id}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-slate-950/80 border border-slate-800 text-indigo-300 shadow-inner"
                  >
                    {item.title}
                  </span>
                ))}
              </div>
              <div className="w-8 h-8 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all shadow-md shadow-indigo-500/20 group-hover:translate-x-1">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          </Link>
        ))}

        {!challenges.length && !error && (
          <div className="col-span-full py-16 text-center rounded-3xl glass-panel text-slate-400 font-medium">
            <svg className="w-12 h-12 mx-auto text-indigo-500/50 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <p className="text-sm">{t("challenges.empty")}</p>
          </div>
        )}
      </div>

      {/* Categories & Skills breakdown */}
      <section className="space-y-4 pt-6">
        <h2 className="text-2xl font-extrabold tracking-tight gradient-text">{t("challenges.skills")}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {categories.filter((category) => category.skills?.length).map((category) => (
            <div
              key={category.id}
              className="p-6 rounded-3xl glass-panel space-y-3"
            >
              <div>
                <h3 className="font-bold text-lg text-slate-900 dark:text-white">{category.name}</h3>
                {category.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">{category.description}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                {(category.skills || []).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSkill(item.slug)}
                    className={`text-xs px-3 py-1.5 rounded-xl border font-bold transition-all ${
                      skill === item.slug
                        ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-indigo-500 shadow-md shadow-indigo-600/30 scale-105"
                        : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-indigo-500/50 hover:text-white"
                    }`}
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
