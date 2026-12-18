import {useLocation} from "react-router-dom";
import LearningIcon from "./LearningIcon";

export default function PageIntro({ title, description, tone = "green", mark, icon, children }) {
  const area=useLocation().pathname.split("/")[1];
  const art="reset-password login challenges daily exam oral-exam exam-plan practice ai-quiz live-quiz review-cards shared-quizzes language-lab language-check typing vocabulary dictation english-dialogues groups feed achievements leaderboard title-cases badge-cases news notifications support admin-statistics question-reports".split(" ").includes(area);
  return (
    <header className={"section-intro tone-" + tone + (art?" art74":"")}>
      <div className="section-intro-copy">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {children}
      </div>
      {icon ? <LearningIcon name={icon} /> : mark && <span className="section-intro-mark" aria-hidden="true">{mark}</span>}
    </header>
  );
}
