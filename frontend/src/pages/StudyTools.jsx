import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const field = "rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700";
const panel = "stats-card max-w-3xl space-y-3 rounded-xl p-4";
const primary = "gradient-btn w-fit rounded-lg px-4 py-2";
const errorText = "Не удалось выполнить действие. Попробуй ещё раз.";
const titles = { "study-plan": "План к контрольной", "my-search": "Поиск по своим материалам", "notes-quiz": "Тест по конспекту", "review-sheet": "Лист повторения" };

export default function StudyTools({ page }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const View = { "study-plan": Plan, "my-search": Search, "notes-quiz": Material, "review-sheet": ReviewSheet }[page];
  return <section className="space-y-5">
    <PageIntro title={titles[page] || "Учебные инструменты"} />
    {View ? (
      loading ? <p role="status">{t("common.loading")}</p> : !user ? (
        <Link className="choice-pill" state={{ next: "/" + page }} to="/login">{t("nav.login")}</Link>
      ) : <View key={user.username} />
    ) : <ul className="grid max-w-3xl gap-2">
      {[["language-lab", t("nav.language-lab")], ["dictation", t("quick.dictation")], ["english-dialogues", t("quick.dialogues")],
        ["skill-map", t("quick.skillMap")], ["homework", t("quick.homework")], ["adaptive-practice", t("quick.adaptive")], ["workshop", t("quick.workshop")], ["formulas", t("quick.formulas")], ["units", t("quick.units")], ["formula-trainer", t("quick.trainer")], ["study-journal", t("nav.study-journal")], ...Object.entries(titles), ["learning-paths", "Маршруты и практика"], ["laboratory", "Интерактивная лаборатория"],
        ["diagnostic", "Подобрать уровень"], ["peer-review", "Взаимная проверка решений"], ["live-quiz", "Живая викторина"]].map(([slug, title]) =>
        <li key={slug}><Link className="desk-format" to={"/" + slug}>{title}<span aria-hidden="true"> →</span></Link></li>
      )}
    </ul>}
  </section>;
}

function Plan() {
  const [plan, setPlan] = useState(null);
  const [subject, setSubject] = useState("");
  const [date, setDate] = useState("");
  const [topics, setTopics] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api("/practice/study-plan/").then((data) => {
      if (active && data) {
        setPlan(data); setSubject(data.subject); setDate(data.exam_date); setTopics(data.topics.join("\n"));
      }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  async function save(method, body) {
    setBusy(true); setError(false);
    try { setPlan(await api("/practice/study-plan/", { method, body })); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <form className={panel + " grid"} onSubmit={(event) => {
      event.preventDefault();
      save("PUT", { subject, exam_date: date, topics: topics.split("\n").map((item) => item.trim()).filter(Boolean) });
    }}>
      <label className="grid gap-1">Предмет <input className={field} required maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
      <label className="grid gap-1">Дата контрольной <input className={field} required type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="grid gap-1">Темы, по одной на строку <textarea required rows={5} className={field} value={topics} onChange={(e) => setTopics(e.target.value)} /></label>
      <button type="submit" className={primary} disabled={busy}>Сохранить план</button>
    </form>
    {error && <p role="alert">{errorText}</p>}
    {plan && <section className={panel}>
      <h2 className="font-bold">{plan.subject} · {plan.completed.length} / {plan.topics.length}</h2>
      {!plan.schedule.length && <p>Все темы пройдены.</p>}
      <ul className="space-y-1">
        {plan.schedule.map((item) => <li key={item.index}><label className="flex gap-2">
          <input type="checkbox" checked={false} disabled={busy} onChange={() => save("PATCH", { index: item.index, done: true })} />
          {item.day} · {item.topic}
        </label></li>)}
        {plan.completed.map((index) => <li key={index}><label className="flex gap-2">
          <input type="checkbox" checked disabled={busy} onChange={() => save("PATCH", { index, done: false })} /><s>{plan.topics[index]}</s>
        </label></li>)}
      </ul>
    </section>}
  </div>;
}

function Search() {
  const [params, setParams] = useSearchParams();
  const initial = (params.get("q") || "").trim().slice(0, 120);
  return <SearchResults key={initial} initial={initial} onSearch={(q) => setParams({ q })} />;
}

function SearchResults({ initial, onSearch }) {
  const [query, setQuery] = useState(initial);
  const [request, setRequest] = useState({});
  const [revision, setRevision] = useState(0);
  const { error, results } = request;
  const busy = initial.length >= 2 && !error && !results;
  useEffect(() => {
    if (initial.length < 2) return;
    const controller = new AbortController();
    api("/practice/search/?q=" + encodeURIComponent(initial), { signal: controller.signal })
      .then((results) => { if (!controller.signal.aborted) setRequest({ results }); })
      .catch(() => { if (!controller.signal.aborted) setRequest({ error: true }); });
    return () => controller.abort();
  }, [initial, revision]);

  function search(event) {
    event.preventDefault();
    const value = query.trim();
    if (value !== initial) onSearch(value);
    else { setRequest({}); setRevision((previous) => previous + 1); }
  }
  const paths = { review: "/my-work/", bookmark: "/bookmarks#", card: "/review-cards#", quiz: "/practice/", note: "/notes#" };
  const names = { review: "Разбор", bookmark: "Закладка", card: "Карточка", quiz: "Тест", note: "Заметка" };
  return <div className="space-y-4">
    <form className="flex max-w-3xl flex-wrap gap-2" onSubmit={search}>
      <input className={field + " min-w-0 flex-1"} minLength={2} maxLength={120} required value={query}
        aria-label="Слова для поиска" placeholder="Например, закон Ома" onChange={(e) => setQuery(e.target.value)} />
      <button type="submit" className={primary} disabled={busy || query.trim().length < 2}>Найти</button>
    </form>
    {error && <p role="alert">{errorText}</p>}
    {results?.length === 0 && <p>Ничего не найдено.</p>}
    <ul className="grid max-w-3xl gap-2">{results?.map((item) => <li key={item.kind + item.id} className={panel}>
      <Link className="font-bold underline" to={paths[item.kind] + item.id}>{names[item.kind]} · {item.title}</Link>
      <p className="break-words text-sm">{item.excerpt}</p>
    </li>)}</ul>
  </div>;
}

function Material() {
  const navigate = useNavigate();
  const { lang } = useI18n();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function generate(event) {
    event.preventDefault(); setBusy(true); setError("");
    const body = new FormData();
    body.set("title", title); body.set("text", text); body.set("locale", lang);
    if (file) body.set("attachment", file);
    try { const item = await api("/practice/from-material/", { method: "POST", body }); navigate("/practice/" + item.id); }
    catch (failure) {
      setError(failure.status === 422 ? "Для пяти вопросов нужен более полный текст или хорошо читаемое фото." : errorText);
    } finally { setBusy(false); }
  }
  return <form className={panel + " grid"} onSubmit={generate}>
    <p className="text-sm">Прикрепи фото, текстовый PDF или вставь текст. В разборе появятся выдержки из конспекта.</p>
    <label className="grid gap-1">Тема <input required className={field} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
    <label className="grid gap-1">Текст конспекта <textarea className={field} rows={6} maxLength={16000} value={text} onChange={(e) => setText(e.target.value)} /></label>
    <label className="grid gap-1">Файл до 5 МБ <input type="file" accept=".txt,.md,.pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
    <button type="submit" className={primary} disabled={busy || (!text.trim() && !file)}>Составить пять вопросов</button>
    {busy && <p role="status">Читаем конспект и подбираем вопросы…</p>}
    {error && <p role="alert">{error}</p>}
  </form>;
}

function ReviewSheet() {
  const [cards, setCards] = useState([]);
  const [topic, setTopic] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api("/practice/review-cards/").then((data) => { if (active) setCards(data.items); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  const choices = [...new Set(cards.map((card) => card.topic))];
  const selected = cards.filter((card) => !topic || card.topic === topic).slice(0, 6);
  return <div className="space-y-4">
    <div className="sheet-actions flex flex-wrap gap-2">
      <select value={topic} onChange={(event) => setTopic(event.target.value)} aria-label="Предмет листа" className={field}>
        <option value="">Все темы</option>{choices.map((name) => <option key={name}>{name}</option>)}
      </select>
      <button type="button" className={primary} onClick={() => window.print()} disabled={!selected.length}>Распечатать или сохранить PDF</button>
    </div>
    {error && <p role="alert">{errorText}</p>}
    {!selected.length ? <p>Добавь карточки или перенеси ошибки из тестов. Они появятся здесь.</p> : (
      <article className={panel + " review-sheet"}>
        <h2 className="text-xl font-bold">Лист повторения{topic && " · " + topic}</h2>
        <h3 className="font-bold">Самопроверка</h3>
        <ol className="list-decimal space-y-1 pl-5">{selected.map((card) => <li key={card.id}>{card.prompt}</li>)}</ol>
        <h3 className="font-bold">Ответы и формулы</h3>
        <ol className="list-decimal space-y-1 pl-5">{selected.map((card) => <li key={card.id} className="whitespace-pre-wrap">{card.answer}</li>)}</ol>
      </article>
    )}
  </div>;
}
