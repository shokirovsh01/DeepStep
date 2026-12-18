import { useEffect, useState } from "react";
import { api } from "../api/client";
import BankPanel from "./BankPanel";
import PageIntro from "../components/PageIntro";
import { QuestionEditor } from "../components/QuestionEditor";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

export default function QuestionReports() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user?.is_staff) return <p role="alert">{t("stats.forbidden")}</p>;
  return <ReportList key={user.username} />;
}

const path = "/practice/reports/admin/";

function ReportList() {
  const { t } = useI18n();
  const [items, setItems] = useState(null);
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState("");
  const [question, setQuestion] = useState(null);
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api(path), api("/challenges/quiz/categories/", { auth: false })])
      .then(([rows, topics]) => { if (active) { setItems(rows); setCategories(topics); } })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  async function resolve(event) {
    event.preventDefault();
    setBusy(true);
    setError(false);
    try {
      await api(path + selected + "/", { method: "PATCH", body: { resolution: note, correction: question || undefined, publish_category: question && category ? category : undefined } });
      setSelected(null);
      setItems(await api(path));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <PageIntro title={t("report.admin")} description={t("report.adminIntro")} />
      <BankPanel/>
      <h2 className="text-xl font-bold">Обращения по вопросам</h2>
      {error && <p role="alert">{t("practice.error")}</p>}
      {!items && !error && <p role="status">{t("common.loading")}</p>}
      {items?.length === 0 && <p>{t("report.empty")}</p>}
      <ul className="grid max-w-3xl gap-3">
        {items?.map((row) => (
          <li key={row.id} className="stats-card space-y-2 rounded-xl p-4">
            <h2 className="font-bold">{row.question.prompt}</h2>
            <p className="text-sm">{row.question.options[row.question.correct_index]} · {row.question.explanation}</p>
            <p className="whitespace-pre-wrap break-words text-sm"><strong>{row.username}</strong> · {row.comment}</p>
            {row.resolved && <p className="break-words text-sm">{t("report.resolved")} · {row.resolution}</p>}
            {!row.resolved && selected !== row.id && (
              <button type="button" className="choice-pill" onClick={() => { setSelected(row.id); setNote(""); setQuestion(null); setCategory(""); }}>
                {t("report.review")}
              </button>
            )}
            {selected === row.id && (
              <form className="grid justify-items-start gap-2" onSubmit={resolve}>
                {row.bank && (
                  <label className="flex gap-2">
                    <input type="checkbox" checked={Boolean(question)} onChange={(event) => setQuestion(event.target.checked ? row.bank : null)} />
                    {t("report.correctBank")}
                  </label>
                )}
                {!row.bank && <label className="flex gap-2">
                  <input type="checkbox" checked={Boolean(question)} onChange={(e) => {
                    setQuestion(e.target.checked ? row.question : null);
                    setCategory(e.target.checked ? categories[0]?.slug || "" : "");
                  }} />
                  Проверить и опубликовать в общем банке
                </label>}
                {question && !row.bank && <label className="grid gap-1">Предмет
                  <select className="rounded-lg border border-slate-600 p-2" value={category} onChange={(e) => setCategory(e.target.value)}>
                    {categories.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                  </select>
                </label>}
                {question && <QuestionEditor item={question} change={setQuestion} />}
                <textarea required minLength={3} maxLength={1200} aria-label={t("report.resolution")}
                  placeholder={t("report.resolution")} value={note} onChange={(event) => setNote(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2 dark:border-slate-700" />
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy || (question && !row.bank && !category)} type="submit" className="gradient-btn rounded-lg px-3 py-2">{t("report.resolve")}</button>
                  <button disabled={busy} type="button" className="choice-pill" onClick={() => setSelected(null)}>{t("notes.cancel")}</button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
