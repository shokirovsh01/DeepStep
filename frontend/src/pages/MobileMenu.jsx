import {useCatalog} from "../components/useCatalog";
import { Link, useNavigate } from "react-router-dom";
import { mediaUrl } from "../api/client";
import LearningIcon from "../components/LearningIcon";
import { MobileIcon } from "../components/MobileLayout";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const account = [
  ["/profile", "nav.profile", "mobile"], ["/statistics", "nav.statistics", "progress"],
  ["/achievements", "nav.achievements", "leaderboard"], ["/title-cases", "nav.title-cases", "shared"],
  ["/badge-cases", "mobile.badges", "sport"], ["/bookmarks", "nav.bookmarks", "cards"], ["/notes", "nav.notes", "written"],
  ["/my-work/mistakes", "mobile.mistakes", "diagnostic"], ["/my-work/progress", "mobile.subjectProgress", "skillMap"],
  ["/learning-goal", "nav.learning-goal", "adaptive"], ["/groups", "nav.groups", "peerReview"],
  ["/notifications", "nav.notifications", "liveQuiz"],
];
const learning = [
  ["/challenges", "nav.challenges", "quiz"], ["/daily", "daily.title", "daily"], ["/ai-quiz", "generate.title", "aiQuiz"],
  ["/exam", "mobile.exam", "exam"], ["/challenges?mode=study", "study.mode", "study"],
  ["/challenges?mode=written", "quiz.written", "written"], ["/study-tools", "nav.study-tools", "studyTools"],
  ["/language-lab", "nav.language-lab", "languages"], ["/review-cards", "nav.review-cards", "cards"],
  ["/homework", "quick.homework", "homework"], ["/study-journal", "nav.study-journal", "journal"],
  ["/workshop", "quick.workshop", "workshop"], ["/skill-map", "quick.skillMap", "skillMap"],
  ["/adaptive-practice", "quick.adaptive", "adaptive"], ["/learning-paths", "quick.paths", "learningPath"],
  ["/laboratory", "quick.lab", "physics"],
];
const community = [
  ["/games", "nav.games", "games"], ["/subjects", "nav.subjects", "study"], ["/school", "nav.school", "school"], ["/academy", "nav.academy", "university"], ["/career", "nav.career", "skillMap"], ["/world", "nav.world", "geography"], ["/plans", "nav.plans", "economics"], ["/universe", "nav.universe", "astronomy"], ["/personal", "nav.personal", "art"], ["/social", "nav.social", "dialogues"], ["/channels", "nav.channels", "dialogues"], ["/friends", "nav.friends", "dialogues"], ["/leaderboard", "nav.leaderboard", "leaderboard"], ["/feed", "nav.feed", "assistant"],
  ["/shared-quizzes", "mobile.sharedQuizzes", "shared"], ["/live-quiz", "quick.live", "liveQuiz"],
  ["/peer-review", "mobile.peerReview", "peerReview"], ["/sandbox", "nav.sandbox", "javascript"], ["/news", "nav.news", "journal"],
  ["/support", "nav.support", "assistant"],
];

export default function MobileMenu() {
  const { user, logout } = useAuth();
  const { t,lang } = useI18n();
  const navigate = useNavigate();

  const admin=[["/admin-statistics", "nav.admin-statistics", "progress"], ["/question-reports", "mobile.reports", "diagnostic"]];
  const {matches,bar}=useCatalog();
  const prompt=lang==="en"?"Find a section":lang==="tg"?"Ҷустуҷӯи бахш":"Найти раздел";
  const results=[...learning,...(user?account:[]),...community,["/about","nav.about","web"],...(user?.is_staff?admin:[])].filter(([path,key])=>matches(t(key),path));
  function links(items) {
    return <ul className="app-menu-grid">{items.map(([path, key, icon]) => (
      <li key={path}><Link className="app-menu-tile" to={path}>
        <LearningIcon name={icon} /><strong>{t(key)}</strong>
      </Link></li>
    ))}</ul>;
  }

  return <section className="app-menu">
    <h1>{t("mobile.more")}</h1>
    <div className="catalog-search"><LearningIcon name="search" bare/>
      <input type="search" aria-label={prompt} placeholder={prompt} value={bar.query} onChange={e=>bar.setQuery(e.target.value)}/>
      <output>{results.length}</output>
    </div>
    {bar.query.trim()? (results.length?links(results):<p role="status">{lang==="en"?"No matches":lang==="tg"?"Чизе ёфт нашуд":"Ничего не найдено"}</p>):<>
    {user ? <Link to="/profile" className="app-account app-menu-profile">
      {user.avatar ? <img src={mediaUrl(user.avatar)} alt="" /> : <span className="app-account-icon"><MobileIcon name="profile" /></span>}
      <div className="min-w-0 flex-1"><strong className="block">{user.username}</strong><small>{user.xp} XP</small></div>
      <LearningIcon name="arrow" bare />
    </Link> : <div className="app-account app-menu-profile">
      <span className="app-account-icon"><MobileIcon name="profile" /></span>
      <div className="flex min-w-0 flex-wrap items-center gap-2"><Link className="app-primary" to="/login">{t("nav.login")}</Link>
        <Link className="choice-pill" to="/login?mode=register">{t("login.titleRegister")}</Link></div>
    </div>}
    <Link className="app-menu-overview" to="/about">
      <span><strong>{t("nav.about")}</strong><small>{t("about.videoTitle")} · 1:15</small></span>
      <span className="app-menu-preview" aria-hidden="true">
        <img src={import.meta.env.BASE_URL + "videos/deepstep-overview.webp"} alt="" width="1280" height="720" />
        <span className="app-menu-play">▶</span>
      </span>
    </Link>
    {window.deepStepAndroid && <a className="desk-format" href="/offline-preview"><strong>Автономный режим</strong><span aria-hidden="true">›</span></a>}
    <section><h2 className="site-nav-label">{t("shell.learning")}</h2>{links(learning)}</section>
    {user && <section><h2 className="site-nav-label">{t("shell.workspace")}</h2>{links(account)}</section>}
    <section><h2 className="site-nav-label">{t("shell.community")}</h2>{links(community)}</section>
    {user?.is_staff && links(admin)}
    {user && <button type="button" className="choice-pill justify-center" onClick={() => { logout(); navigate("/mobile", { replace: true }); }}>{t("nav.logout")}</button>}
    </>}
  </section>;
}

