import CatalogBar from "./CatalogBar";
import {useCatalog} from "./useCatalog";
import ToolCard from "./ToolCard";
import { Link } from "react-router-dom";
import { useI18n } from "../context/useI18n";
import LearningIcon from "./LearningIcon";
import PageIntro from "./PageIntro";
import { studyToolGroups } from "./studyToolCatalog.js";
import { galaxyCopy } from "../pages/galaxyData";
import "./studyToolCatalog.css";

export default function StudyToolCatalog() {
  const { t, lang } = useI18n();

  const {matches,bar}=useCatalog();
  const groups=studyToolGroups.map(group=>({...group,tools:group.tools.filter(tool=>
    matches(tool.slug,t(tool.title),t(tool.hint),t("studyTools.group."+group.id))
  )})).filter(group=>group.tools.length);
  const count=list=>list.reduce((n,g)=>n+g.tools.length,0);
  return (
    <div className="study-tool-catalog">
      <PageIntro title={t("nav.study-tools")} description={t("studyTools.catalogIntro")} icon="studyTools" tone="blue">
        <Link className="desk-text-link" to="/galaxy/study/tools">
          {galaxyCopy(lang).open} <LearningIcon name="astronomy" bare />
        </Link>
      </PageIntro>

      <CatalogBar {...bar} total={count(studyToolGroups)} results={count(groups)}/>
      {!bar.query.trim()&&<nav aria-label={t("studyTools.categories")}>
        <ul className="study-tool-collections">
          {studyToolGroups.map((group) => (
            <li key={group.id}>
              <a className="study-tool-jump" href={"#tools-" + group.id}>
                <img src={group.image} width="1536" height="1024" alt="" decoding="async" />
                <span className="study-tool-jump-label">
                  {t("studyTools.group." + group.id)}
                  <LearningIcon name="arrow" bare />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>}

      {groups.map((group) => {
        const id = "tools-" + group.id;
        return (
          <section id={id} className="study-tool-group" data-group={group.id} aria-labelledby={id + "-heading"} key={group.id}>
            <h2 id={id + "-heading"}>{t("studyTools.group." + group.id)}</h2>
            <ul className="study-tool-grid">
              {group.tools.map((tool) => (
                <li key={tool.slug}>
                  <ToolCard tool={tool}/>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

