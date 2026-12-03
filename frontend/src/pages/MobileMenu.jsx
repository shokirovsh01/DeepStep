import { Link, useNavigate } from "react-router-dom";
import { mediaUrl } from "../api/client";
import { MobileIcon } from "../components/MobileLayout";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const account = [
  ["/profile", "nav.profile"], ["/statistics", "nav.statistics"], ["/achievements", "nav.achievements"],
  ["/title-cases", "nav.title-cases"], ["/badge-cases", "mobile.badges"], ["/bookmarks", "nav.bookmarks"], ["/notes", "nav.notes"],
  ["/my-work/mistakes", "mobile.mistakes"], ["/my-work/progress", "mobile.subjectProgress"],
  ["/learning-goal", "nav.learning-goal"], ["/groups", "nav.groups"], ["/notifications", "nav.notifications"],
];
const learning = [
  ["/challenges", "nav.challenges"], ["/daily", "daily.title"], ["/ai-quiz", "generate.title"],
  ["/exam", "mobile.exam"], ["/challenges?mode=study", "study.mode"], ["/challenges?mode=written", "quiz.written"],
  ["/study-tools", "nav.study-tools"], ["/language-lab", "nav.language-lab"], ["/review-cards", "nav.review-cards"],
  ["/homework", "quick.homework"], ["/study-journal", "nav.study-journal"], ["/workshop", "quick.workshop"],
  ["/skill-map", "quick.skillMap"], ["/adaptive-practice", "quick.adaptive"],
  ["/learning-paths", "quick.paths"], ["/laboratory", "quick.lab"],
];
const community = [
  ["/games", "nav.games"], ["/leaderboard", "nav.leaderboard"], ["/feed", "nav.feed"],
  ["/shared-quizzes", "mobile.sharedQuizzes"], ["/live-quiz", "quick.live"],
  ["/peer-review", "mobile.peerReview"], ["/sandbox", "nav.sandbox"], ["/news", "nav.news"], ["/about", "nav.about"],
];

export default function MobileMenu() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  function links(items) {
    return <ul className="desk-tools">{items.map(([path, key]) => (
      <li key={path}><Link className="desk-tool" to={path}><strong>{t(key)}</strong><span aria-hidden="true">→</span></Link></li>
    ))}</ul>;
  }

  return <section className="app-menu">
    <h1>{t("mobile.more")}</h1>
    <div className="app-account">
      {user?.avatar ? <img src={mediaUrl(user.avatar)} alt="" /> : <span className="app-account-icon"><MobileIcon name="profile" /></span>}
      {user ? <div><strong className="block">{user.username}</strong><small>{user.xp} XP</small></div>
        : <div className="flex flex-wrap items-center gap-2"><Link className="app-primary" to="/login">{t("nav.login")}</Link><Link className="choice-pill" to="/login?mode=register">{t("login.titleRegister")}</Link></div>}
    </div>
    {window.deepStepAndroid && <a className="desk-format" href="/offline-preview"><strong>Автономный режим</strong><span aria-hidden="true">›</span></a>}
    <section><h2 className="site-nav-label">{t("shell.learning")}</h2>{links(learning)}</section>
    {user && <section><h2 className="site-nav-label">{t("shell.workspace")}</h2>{links(account)}</section>}
    <section><h2 className="site-nav-label">{t("shell.community")}</h2>{links(community)}</section>
    {user?.is_staff && links([["/admin-statistics", "nav.admin-statistics"], ["/question-reports", "mobile.reports"]])}
    {user && <button type="button" className="choice-pill justify-center" onClick={() => { logout(); navigate("/mobile", { replace: true }); }}>{t("nav.logout")}</button>}
  </section>;
}
