import {Favorites} from "./Personal";
import Recent from "../components/Recent";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import GalaxyLaunch from "../components/GalaxyLaunch";
import LearningIcon from "../components/LearningIcon";
import TodayCard from "../components/TodayCard";
import {StudyFinder} from "../components/QuickNavigation";
import planet from "../assets/stitch-planet.png";
import lumi from "../assets/stitch-lumi.png";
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
  { id: "studyTools", to: "/study-tools", title: "nav.study-tools", description: "studyTools.description" },
  { id: "exam", to: "/exam", title: "exam.title", description: "exam.intro" },
  { id: "aiQuiz", to: "/ai-quiz", title: "generate.title", description: "generate.home" },
  { id: "assistant", to: "/assistant", title: "nav.assistant" },
  { id: "games", to: "/games", title: "nav.games" },
];

function HomeLink({ item, format = false, t }) {
  return (
    <Link to={item.to} className={format ? "home-format-link" : "home-tool-link"}>
      <LearningIcon name={item.id} />
      <div className="home-link-copy">
        <h3>{t(item.title)}</h3>
        <p>{t(item.description || "home." + item.id)}</p>
      </div>
      <span className="home-link-arrow" aria-hidden="true"><LearningIcon name="arrow" bare /></span>
    </Link>
  );
}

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
      .then((items) => { if (active) setHistory({ username, latest: items[0] || null, recent:items.slice(0,7).reverse() }); })
      .catch(() => {});
    return () => { active = false; };
  }, [username]);

  const latest = history?.username === username ? history?.latest : null;
  const total = catalog?.reduce((count, item) => count + item.question_count, 0);

  return (
    <div className={compact ? "home-desk home-desk-compact" : "home-desk"}>
      <header className="ds-welcome">
        <h1>{username ? <>{lang==="en"?"Hello":lang==="tg"?"Салом":"Привет"}, {username}</> : t("home.title")}</h1>
        <GalaxyLaunch/>
      </header>
      <div className="ds-overview">
        <section className="ds-next">
          <Link className="ds-guide" to="/assistant"><img src={lumi} alt="" width="42" height="42" />{lang==="ru"?"Луми":"Lumi"} · {t("chat.title")} ↗</Link>
          {user?<TodayCard/>:<h2>{t("home.intro")}</h2>}
          <div className="ds-actions">
            <Link to="/challenges">{t("home.practice")} →</Link>
            <Link to="/challenges?mode=study">{t("study.mode")}</Link>
          </div>
        </section>
        <Link className="ds-planet" to={user?"/orbit":"/galaxy"}>
          <img src={planet} alt="" width="120" height="120"/>
          <div><small>{user?t("orbit.personal"):"DeepStep"}</small>
          <strong>{user?user.xp+" XP":"DeepStep"}</strong>
          {Boolean(catalog?.length)&&<p>{total.toLocaleString(lang)} {t("home.questions")} · {catalog.length} {t("home.categories")}</p>}</div>
        </Link>
      </div>
      {!loading&&user&&latest&&<Link className="ds-results" to="/statistics">
        <div><small>{t("home.progress")} ↗</small>
        {latest?<><h2>{latest.category.name} · {latest.score} / {latest.total}</h2>
          <time dateTime={latest.created_at}>{t("home.last")} · {new Date(latest.created_at).toLocaleDateString(lang)}</time></>:<h2>{t("nav.statistics")}</h2>}</div>
        {latest&&<div className="ds-chart">{history.recent.map((row,i)=><span key={i} title={row.category.name+" · "+row.score+"/"+row.total}>
          <b>{Math.round(100*row.score/(row.total||1))}%</b>
          <i style={{height:Math.max(3,Math.round(52*row.score/(row.total||1)))}}/>
        </span>)}</div>}
      </Link>}
      <Recent/>
      <Favorites/>
      <StudyFinder/>
      <section className="home-section" aria-labelledby="home-formats">
        <h2 id="home-formats">{t("home.openSection")}</h2>
        <ul className="home-format-grid">
          {formats.map((item) => <li key={item.id}><HomeLink item={item} format t={t} /></li>)}
        </ul>
      </section>

      <section className="home-section" aria-labelledby="home-tools">
        <h2 id="home-tools">{t("nav.study-tools")}</h2>
        <ul className="home-tool-grid">
          {tools.filter((item) => compact || !item.compact).map((item) => (
            <li key={item.id}><HomeLink item={item} t={t} /></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
