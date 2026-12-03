import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";

const base = "/practice/homework/";
const box = "stats-card rounded-xl p-4";
const field = "rounded-lg border border-slate-400 px-3 py-2";
const primary = "gradient-btn rounded-lg px-4 py-2";
const original = { title: "", subject: "", due_on: "", destination: "", draft: "" };
const date = new Intl.DateTimeFormat("ru", { dateStyle: "medium", timeZone: "UTC" });
const errorText = "Не удалось выполнить действие. Для ссылки укажи путь из DeepStep, например /workshop, или оставь поле пустым.";

function offset(day, days) {
  const current = new Date(day + "T00:00:00Z");
  current.setUTCDate(current.getUTCDate() + days);
  return current.toISOString().slice(0, 10);
}

export default function Homework() {
  const { user, loading } = useAuth();
  return <section className="mx-auto max-w-5xl space-y-4">
    <PageIntro title="Дневник домашки" description="Личные задания, черновики и сроки учебных групп на одной неделе." />
    {user ? <Week key={user.username} /> : loading ? <p role="status">Загрузка…</p> :
      <Link className="choice-pill" to="/login" state={{ next: "/homework" }}>Войти</Link>}
  </section>;
}

function Week() {
  const [week, setWeek] = useState("");
  const [data, setData] = useState(null);
  const [form, setForm] = useState(original);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api(base + (week ? "?week=" + week : ""), { signal: controller.signal }).then((value) => {
      if (!controller.signal.aborted) setData(value);
    }).catch(() => { if (!controller.signal.aborted) setError("Не удалось загрузить неделю."); });
    return () => controller.abort();
  }, [week, revision]);

  function move(day) {
    setData(null); setError(""); setEditing(null); setForm(original); setWeek(day);
  }

  async function save(method, id, body) {
    setError(""); setBusy(true);
    try {
      const response = await api(base + (id ? id + "/" : ""), { method, body });
      if (method === "POST" || (method === "PATCH" && body && "due_on" in body)) {
        setForm(original); setEditing(null);
        if (data && (response.due_on < data.week || response.due_on > offset(data.week, 6))) move(response.due_on);
        else setRevision((value) => value + 1);
      } else setRevision((value) => value + 1);
    } catch { setError(errorText); }
    finally { setBusy(false); }
  }

  const rows = data ? [...data.items, ...data.assigned.map((item) => ({ ...item, assigned: true }))]
    .sort((a, b) => a.due_on.localeCompare(b.due_on) || Number(a.done) - Number(b.done)) : [];
  const defaultDay = data && data.today >= data.week && data.today <= offset(data.week, 6) ? data.today : data?.week || "";
  const options = [...new Set(rows.map((item) => item.due_on))];
  return <section className="space-y-4">
    <div className="choice-pills">
      <button type="button" className="choice-pill" disabled={!data || busy} onClick={() => move(offset(data.week, -7))}>← Прошлая неделя</button>
      <button type="button" className="choice-pill" disabled={!week || busy} onClick={() => move("")}>Эта неделя</button>
      <button type="button" className="choice-pill" disabled={!data || busy} onClick={() => move(offset(data.week, 7))}>Следующая неделя →</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Загрузка…</p>}
    {data && <>
      <h2 className="font-bold">{date.format(new Date(data.week + "T00:00Z"))} — {date.format(new Date(offset(data.week, 6) + "T00:00Z"))}</h2>
      {!rows.length && <p>На этой неделе заданий пока нет.</p>}
      {options.map((day) => <section className="space-y-2" key={day}>
        <h3 className="font-bold">{date.format(new Date(day + "T00:00Z"))}</h3>
        <ul className="grid gap-2">{rows.filter((row) => row.due_on === day).map((row) => <li className={box + " space-y-2"} key={(row.assigned ? "group-" : "personal-") + row.id}>
          <div className="flex flex-wrap items-center gap-3">
            <strong className="break-words">{row.title}</strong>
            <span className="text-sm">{row.subject}{row.assigned ? " · задание группы" : ""}</span>
            <span className="text-sm font-semibold">{row.done ? "Выполнено" : row.due_on < data.today ? "Просрочено" : "В работе"}</span>
          </div>
          {row.draft && <p className="line-clamp-2 whitespace-pre-wrap break-words text-sm">{row.draft}</p>}
          <div className="choice-pills">
            {row.destination && <Link className="choice-pill" to={row.destination}>Открыть задание</Link>}
            {!row.assigned && <>
              <button type="button" className="choice-pill" disabled={busy} onClick={() => save("PATCH", row.id, { done: !row.done })}>
                {row.done ? "Вернуть в работу" : "Отметить выполненным"}</button>
              <button type="button" className="choice-pill" onClick={() => {
                setEditing(row.id); setForm({ title: row.title, subject: row.subject, due_on: row.due_on, destination: row.destination, draft: row.draft });
                document.getElementById("homework-form")?.scrollIntoView({ block: "center" });
              }}>Открыть черновик</button>
              <button type="button" className="choice-pill" disabled={busy} onClick={() => {
                if (window.confirm("Удалить задание и его черновик?")) save("DELETE", row.id);
              }}>Удалить</button>
            </>}
          </div>
        </li>)}</ul>
      </section>)}
      <form id="homework-form" className={box + " grid max-w-3xl gap-3"} onSubmit={(event) => {
        event.preventDefault();
        save(editing ? "PATCH" : "POST", editing, { ...form, due_on: form.due_on || defaultDay });
      }}>
        <h2 className="text-lg font-bold">{editing ? "Редактировать задание" : "Добавить домашку"}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">Задание <input className={field} required maxLength={140} value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label className="grid gap-1">Предмет <input className={field} required maxLength={80} value={form.subject}
            onChange={(event) => setForm({ ...form, subject: event.target.value })} /></label>
          <label className="grid gap-1">Срок <input className={field} type="date" required value={form.due_on || defaultDay}
            onChange={(event) => setForm({ ...form, due_on: event.target.value })} /></label>
          <label className="grid gap-1">Ссылка в DeepStep <input className={field} maxLength={160} value={form.destination}
            placeholder="/workshop" onChange={(event) => setForm({ ...form, destination: event.target.value })} /></label>
        </div>
        <label className="grid gap-1">Черновик <textarea className={field} rows={4} maxLength={8000} value={form.draft}
          onChange={(event) => setForm({ ...form, draft: event.target.value })} /></label>
        <div className="choice-pills">
          <button type="submit" className={primary} disabled={busy}>{editing ? "Сохранить черновик" : "Добавить задание"}</button>
          {editing && <button type="button" className="choice-pill" onClick={() => { setEditing(null); setForm(original); }}>Отмена</button>}
        </div>
      </form>
    </>}
  </section>;
}
