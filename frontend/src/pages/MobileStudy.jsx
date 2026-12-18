import { Link } from "react-router-dom";
import LearningIcon from "../components/LearningIcon";
import { useI18n } from "../context/useI18n";
import studyImage from "../assets/study-tools-practice.webp";

const sections = [
  {
    title: "home.openSection",
    items: [
      ["/daily", "daily.title", "daily"],
      ["/ai-quiz", "generate.title", "aiQuiz"],
      ["/exam", "exam.title", "exam"],
      ["/challenges?mode=study", "study.mode", "study"],
      ["/challenges?mode=written", "quiz.written", "written"],
      ["/adaptive-practice", "quick.adaptive", "adaptive"],
    ],
  },
  {
    title: "nav.study-tools",
    items: [
      ["/study-tools", "mobile.allStudyTools", "studyTools"],
      ["/language-lab", "nav.language-lab", "languages"],
      ["/typing", "mobile.typingTrainer", "written"],
      ["/review-cards", "nav.review-cards", "cards"],
      ["/homework", "quick.homework", "homework"],
      ["/study-journal", "nav.study-journal", "journal"],
      ["/skill-map", "quick.skillMap", "skillMap"],
      ["/workshop", "quick.workshop", "workshop"],
    ],
  },
];

export default function MobileStudy() {
  const { t } = useI18n();
  return <div className="app-study">
    <header className="app-study-hero">
      <img src={studyImage} alt="" fetchPriority="high" />
      <div>
        <h1>{t("mobile.study")}</h1>
        <Link className="app-primary" to="/challenges">
          <LearningIcon name="quiz" bare /> {t("nav.challenges")} <LearningIcon name="arrow" bare />
        </Link>
      </div>
    </header>
    {sections.map(({ title, items }) => <section key={title} className="app-study-section">
      <h2>{t(title)}</h2>
      <ul className="app-menu-grid">
        {items.map(([to, titleKey, icon]) => <li key={to}>
          <Link className="app-menu-tile" to={to}>
            <LearningIcon name={icon} />
            <strong>{t(titleKey)}</strong>
          </Link>
        </li>)}
      </ul>
    </section>)}
  </div>;
}
