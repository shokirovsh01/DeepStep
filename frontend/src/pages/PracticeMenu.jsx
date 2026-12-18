import ToolCard from "../components/ToolCard";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import Dropdown from "../components/Dropdown";
import PageIntro from "../components/PageIntro";
import { QuestionEditor } from "../components/QuestionEditor";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const groups = ["mixed", "school", "coding"];
const emptyQuestion = { prompt: "", options: ["", "", "", ""], correct_index: 0, explanation: "" };

export function PracticeHistory({ kind }) {
  const { t, lang } = useI18n();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api("/practice/?kind=" + kind).then((data) => { if (active) setItems(data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [kind]);
  return (
    <section className="max-w-3xl space-y-2">
      <h2 className="text-lg font-bold">{t(kind === "shared" ? "shared.mine" : "practice.history")}</h2>
      {error && <p role="alert">{t("practice.error")}</p>}
      {!items && !error && <p role="status">{t("common.loading")}</p>}
      {items?.length === 0 && <p>{t("practice.empty")}</p>}
      <ul className="grid gap-2">
        {items?.map((item) => (
          <li key={item.id}>
            <Link to={"/practice/" + item.id} className="desk-format">
              <span className="min-w-0 break-words font-semibold">
                {kind === "exam" ? t("exam." + item.title) : item.title}
                {kind !== "shared" && <small className="block font-normal">{t(item.finished ? "practice.finished" : "practice.unfinished")}</small>}
              </span>
              <time className="shrink-0 text-sm text-slate-600 dark:text-slate-300" dateTime={item.created_at}>
                {new Date(item.created_at).toLocaleDateString(lang, { dateStyle: "medium" })}
              </time>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function PracticeMenu({ shared = false }) {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  return (
    <section className="space-y-5">
      <PageIntro title={t(shared ? "shared.title" : "exam.title")} description={t(shared ? "shared.intro" : "exam.intro")} />
      {!shared && <div className="study-related"><ToolCard slug="oral-exam"/><ToolCard slug="exam-plan"/></div>}
      {loading ? <p role="status">{t("common.loading")}</p> : !user ? (
        <Link to="/login" state={{ next: shared ? "/shared-quizzes" : "/exam" }} className="choice-pill">{t("nav.login")}</Link>
      ) : <>
        {shared ? <SharedForm /> : <ExamForm />}
        <PracticeHistory key={user.username} kind={shared ? "shared" : "exam"} />
      </>}
    </section>
  );
}

function ExamForm() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [group, setGroup] = useState("mixed");
  const [status, setStatus] = useState("");
  async function start() {
    setStatus("busy");
    try {
      const data = await api("/practice/", { method: "POST", body: { kind: "exam", group } });
      navigate("/practice/" + data.id);
    } catch {
      setStatus("error");
    }
  }
  return (
    <div className="flex flex-wrap items-start gap-2">
      <Dropdown label={t("quiz.category")} value={group} onChange={setGroup}
        options={groups.map((value) => ({value, label: t("exam." + value)}))} />
      <button type="button" className="gradient-btn rounded-xl px-4 py-2" onClick={start} disabled={status === "busy"}>{t("exam.start")}</button>
      {status === "error" && <p role="alert">{t("practice.error")}</p>}
    </div>
  );
}

function SharedForm() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState("");
  const [bank, setBank] = useState({ category: null, items: [] });
  const [selected, setSelected] = useState([]);
  const [custom, setCustom] = useState([]);
  const [status, setStatus] = useState("");
  const total = selected.length + custom.length;
  useEffect(() => {
    let active = true;
    api("/challenges/quiz/categories/", { auth: false }).then((items) => {
      if (active) { setCategories(items); setCategory(items[0]?.slug || ""); }
    }).catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!category) return;
    let active = true;
    api("/practice/bank/?category=" + encodeURIComponent(category))
      .then((items) => { if (active) setBank({category, items}); })
      .catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, [category]);

  async function publish(event) {
    event.preventDefault();
    if (total === 0 || status === "busy") return;
    setStatus("busy");
    try {
      const data = await api("/practice/", { method: "POST", body: { kind: "shared", title, bank_ids: selected, questions: custom.map(({ prompt, options, correct_index, explanation }) => ({ prompt, options, correct_index, explanation })) } });
      navigate("/practice/" + data.id);
    } catch {
      setStatus("error");
    }
  }

  return (
    <form className="stats-card max-w-3xl space-y-4 rounded-xl p-4" onSubmit={publish}>
      <label className="grid gap-1 font-semibold">{t("shared.name")}
        <input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)}
          className="rounded-lg border border-slate-300 p-2 dark:border-slate-700" />
      </label>
      <details>
        <summary className="cursor-pointer font-semibold">{t("shared.bank")}</summary>
        <div className="mt-3 space-y-2">
          <Dropdown label={t("quiz.category")} value={category} onChange={setCategory}
            options={categories.map(({ slug, name }) => ({ value: slug, label: name }))} />
          {bank.category === category && bank.items.map((item) => (
            <label key={item.id} className="flex items-start gap-2 rounded-lg border border-slate-300 p-2 dark:border-slate-700">
              <input className="mt-1" type="checkbox" checked={selected.includes(item.id)} disabled={total >= 20 && !selected.includes(item.id)}
                onChange={(event) => setSelected(event.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))} />
              <span>{item.prompt}</span>
            </label>
          ))}
        </div>
      </details>
      {custom.map((item) => (
        <div key={item.key} className="space-y-2">
          <QuestionEditor item={item} change={(next) => setCustom((list) => list.map((old) => old.key === item.key ? next : old))} />
          <button type="button" className="choice-pill" onClick={() => setCustom((list) => list.filter((old) => old.key !== item.key))}>
            {t("shared.remove")}
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="choice-pill" disabled={total >= 20}
          onClick={() => setCustom([...custom, { ...emptyQuestion, key: crypto.randomUUID() }])}>{t("shared.add")}</button>
        <span>{total} / 20</span>
        <button type="submit" className="gradient-btn rounded-xl px-4 py-2 disabled:opacity-50"
          disabled={!total || !title.trim() || status === "busy"}>{t("shared.publish")}</button>
      </div>
      {status === "error" && <p role="alert">{t("shared.error")}</p>}
    </form>
  );
}
