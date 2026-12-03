import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import TodayCard from "../components/TodayCard";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const formats = [
  { id: "daily", to: "/daily", title: "daily.title", description: "daily.home" },
  { id: "quiz", to: "/challenges", title: "quiz.mode", description: "learning.quiz" },
  { id: "study", to: "/challenges?mode=study", title: "study.mode", description: "home.study" },
  { id: "written", to: "/challenges?mode=written", title: "quiz.written", description: "home.written" },
];

const tools = [
  { id: "homework", to: "/homework", title: "quick.homework", description: "quick.homeworkHint" },
  { id: "skillMap", to: "/skill-map", title: "quick.skillMap", description: "quick.skillMapHint" },
  { id: "languages", to: "/language-lab", title: "nav.language-lab", description: "quick.languageHint" },
  { id: "adaptive", to: "/adaptive-practice", title: "quick.adaptive", description: "quick.adaptiveHint" },
  { id: "workshop", to: "/workshop", title: "quick.workshop", description: "quick.workshopHint" },
  { id: "formulas", to: "/formulas", title: "quick.formulas", description: "quick.formulasHint" },
  { id: "cards", to: "/review-cards", title: "nav.review-cards", description: "mobile.cardsHint", compact: true },
  { id: "journal", to: "/study-journal", title: "nav.study-journal", description: "journal.intro" },
  { id: "mobile", to: "/mobile", title: "mobile.home", description: "mobile.description" },
  { id: "studyTools", to: "/study-tools", title: "nav.study-tools", description: "studyTools.description" },
  { id: "exam", to: "/exam", title: "exam.title", description: "exam.intro" },
  { id: "aiQuiz", to: "/ai-quiz", title: "generate.title", description: "generate.home" },
  { id: "assistant", to: "/assistant", title: "nav.assistant" },
  { id: "games", to: "/games", title: "nav.games" },
];

export default function Home({ compact = false }) {
  const { t, lang } = useI18n();
  const { user, loading } = useAuth();
  const username = user?.username;
  const [catalog, setCatalog] = useState(null);
  const [history, setHistory] = useState(null);

  useEffect(() => {
    let active = true;
    api("/challenges/quiz/categories/", { auth: false })
      .then((items) => { if (active) setCatalog(items); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!username) return;
    let active = true;
    api("/challenges/quiz/history/list/")
      .then((items) => { if (active) setHistory({ username, latest: items[0] || null }); })
      .catch(() => {});
    return () => { active = false; };
  }, [username]);

  const latest = history?.username === username ? history?.latest : null;
  const total = catalog?.reduce((count, item) => count + item.question_count, 0);

  return (
    <div className="home-desk">
      <header className="desk-heading">
        <div className="desk-heading-copy">
          <h1>{t("home.title")}</h1>
          <p>{t("home.intro")}</p>
          <Link className="desk-start gradient-btn" to="/challenges">
            {t("home.practice")} <span aria-hidden="true">→</span>
          </Link>
          {Boolean(catalog?.length) && (
            <dl className="desk-bank">
              <div><dt>{t("home.questions")}</dt><dd>{total}</dd></div>
              <div><dt>{t("home.categories")}</dt><dd>{catalog.length}</dd></div>
            </dl>
          )}
        </div>
        <section className="desk-practice">
          <h2>{t("home.openSection")}</h2>
          <ul className="desk-formats">
            {formats.map((item) => (
              <li key={item.id}>
                <Link to={item.to} className="desk-format">
                  <div>
                    <h3>{t(item.title)}</h3>
                    <p>{t(item.description)}</p>
                  </div>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </header>

      <TodayCard />
      <div className="desk-columns">
        <ul className="desk-tools">
          {tools.filter((item) => compact ? item.id !== "mobile" : !item.compact).map((item) => (
            <li key={item.id}>
              <Link to={item.to} className="desk-tool">
                <div><h2>{t(item.title)}</h2><p>{t(item.description || "home." + item.id)}</p></div>
                <span aria-hidden="true">↗</span>
              </Link>
            </li>
          ))}
        </ul>

        {!loading && (
          <section className="desk-progress">
            <h2>{t("home.progress")}</h2>
            {user ? (
              <>
                <p className="desk-xp">{user.xp} <span>XP</span></p>
                {latest && (
                  <div className="desk-latest">
                    <h3>{t("home.last")}</h3>
                    <p>{latest.category.name} · {latest.score} / {latest.total}</p>
                    <time dateTime={latest.created_at}>
                      {new Date(latest.created_at).toLocaleDateString(lang, { dateStyle: "medium" })}
                    </time>
                  </div>
                )}
              </>
            ) : <p>{t("home.guest")}</p>}
            <Link to={user ? "/statistics" : "/login"} className="desk-text-link">
              {t(user ? "nav.statistics" : "nav.login")} <span aria-hidden="true">→</span>
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}
