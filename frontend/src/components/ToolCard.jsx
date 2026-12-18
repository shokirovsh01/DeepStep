import {Link} from "react-router-dom";
import {useI18n} from "../context/useI18n";
import LearningIcon from "./LearningIcon";
import {findStudyTool} from "./studyToolCatalog";
import "./studyToolCatalog.css";

export default function ToolCard({tool,slug}){
  const {t}=useI18n();
  tool=tool||findStudyTool(slug);
  if(!tool)return null;
  return (
    <Link className="study-tool-card" to={"/" + tool.slug}
      aria-labelledby={tool.slug + "-title"} aria-describedby={tool.slug + "-hint"}>
      <LearningIcon name={tool.icon} />
      <div className="study-tool-copy">
        <h3 id={tool.slug + "-title"}>{t(tool.title)}</h3>
        <p id={tool.slug + "-hint"}>{t(tool.hint)}</p>
      </div>
      <span className="study-tool-arrow"><LearningIcon name="arrow" bare /></span>
    </Link>
  );
}
