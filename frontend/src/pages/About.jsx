import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useI18n } from "../context/useI18n";
import PageIntro from "../components/PageIntro";

const activities = [
  { id: "questions", mark: "?", path: "/challenges", tone: "green" },
  { id: "written", mark: "↵", path: "/challenges?mode=written", tone: "gold" },
  { id: "photos", mark: "∑", path: "/challenges?mode=study", tone: "blue" },
  { id: "games", mark: "♞", path: "/games", tone: "rose" },
];
const commonQuestions = ["account", "xp", "photos", "ai"];

export default function About() {
  const { t } = useI18n();
  const [editorial, setEditorial] = useState([]);

  useEffect(() => {
    let active = true;
    Promise.allSettled(["about", "faq"].map((id) => api("/pages/" + id + "/", { auth: false })))
      .then((items) => {
        if (!active) return;
        setEditorial(items.flatMap((item, index) => (
          item.status === "fulfilled" && item.value?.content?.trim()
            ? [{ ...item.value, id: index }] : []
        )));
      });
    return () => { active = false; };
  }, []);

  return (
    <div className="hub-page about-page">
      <PageIntro title={t("about.title")} description={t("about.platformIntro")} tone="blue" mark={<img src={`${import.meta.env.BASE_URL}favicon.svg?v=6`} alt="" className="size-3/4" />} />
      <section className="about-purpose">
        <h2>{t("about.purpose")}</h2>
        <div className="about-purpose-grid">
          {["school", "independent"].map((id) => (
            <div key={id} className="glass-panel rounded-2xl p-5">
              <h3>{t("about." + id + "Title")}</h3>
              <p>{t("about." + id + "Body")}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="hub-section">
        <h2>{t("about.activities")}</h2>
        <div className="hub-shortcuts">
          {activities.map((item) => (
            <Link className={"hub-shortcut tone-" + item.tone} key={item.id} to={item.path}>
              <span className="hub-stamp" aria-hidden="true">{item.mark}</span>
              <div className="min-w-0">
                <h3>{t("about.activity." + item.id)}</h3>
                <p>{t("about.activity." + item.id + "Body")}</p>
              </div>
              <span className="hub-arrow" aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="about-process">
        <h2>{t("about.process")}</h2>
        <ol>
          {["choose", "review", "revise"].map((id) => (
            <li key={id}>
              <div>
                <h3>{t("about.step." + id)}</h3>
                <p>{t("about.step." + id + "Body")}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="about-faq">
        <h2>{t("about.faq")}</h2>
        <div className="about-answers">
          {commonQuestions.map((id) => (
            <details key={id} className="about-disclosure">
              <summary>{t("about.faq." + id)}<span aria-hidden="true" className="select-chevron" /></summary>
              <p>{t("about.faq." + id + "Body")}</p>
            </details>
          ))}
        </div>
      </section>

      {editorial.length > 0 && (
        <section className="about-editorial">
          <h2>{t("about.editorial")}</h2>
          {editorial.map((page) => (
            <details className="about-disclosure" key={page.id}>
              <summary>{page.title}<span aria-hidden="true" className="select-chevron" /></summary>
              <p>{page.content}</p>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
