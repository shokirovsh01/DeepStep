import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";

const endpoint = "/practice/peer/";
const panel = "stats-card max-w-3xl space-y-3 rounded-xl p-4";
const field = "w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700";
const primary = "gradient-btn rounded-lg px-3 py-2";

export default function PeerReview() {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  return <section className="space-y-5">
    <PageIntro title="Взаимная проверка решений" />
    {loading ? <p role="status">Загрузка…</p> : !user ? <Link className="choice-pill" to="/login" state={{ next: "/peer-review" }}>Войти</Link> :
      <Requests key={user.username} branch={params.get("branch")} />}
  </section>;
}

function Requests({ branch }) {
  const [items, setItems] = useState(null);
  const [step, setStep] = useState("");
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api(endpoint).then((data) => { if (active) setItems(data); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  async function run(action) {
    setBusy(true); setError(false);
    try { await action(); } catch { setError(true); } finally { setBusy(false); }
  }
  async function open(id) {
    setSelected(await api(endpoint + id + "/"));
    setMessage("");
  }
  return <div className="space-y-4">
    <p>Попроси проверить конкретный шаг в опубликованном решении. Разбор других участников появится под запросом.</p>
    {branch ? <form className={panel} onSubmit={(event) => {
      event.preventDefault();
      run(async () => {
        const item = await api(endpoint, { method: "POST", body: { branch_id: Number(branch), step } });
        setItems(await api(endpoint)); setStep(""); await open(item.id);
      });
    }}>
      <Link to={"/feed#solution-" + branch} className="underline">Посмотреть решение</Link>
      <label className="grid gap-1">Какой шаг проверить?
        <textarea className={field} value={step} required minLength={3} maxLength={1800} rows={3}
          onChange={(e) => setStep(e.target.value)} />
      </label>
      <button className={primary} type="submit" disabled={busy}>Попросить проверить</button>
    </form> : <Link className="choice-pill inline-flex" to="/feed">Открыть ленту решений</Link>}
    {error && <p role="alert">Не удалось выполнить действие.</p>}
    {!items && !error && <p role="status">Загрузка…</p>}
    {items?.length === 0 && <p>Запросов пока нет.</p>}
    {selected && <article className={panel}>
      <Link className="font-bold underline" to={"/feed#solution-" + selected.branch_id}>{selected.title}</Link>
      <p className="whitespace-pre-wrap break-words">{selected.step}</p>
      {selected.approach && <p className="whitespace-pre-wrap break-words text-sm">{selected.approach}</p>}
      <ul className="space-y-2">{selected.replies.map((reply) => <li key={reply.id}>
        <strong>{reply.user__username}</strong><p className="whitespace-pre-wrap break-words">{reply.message}</p>
      </li>)}</ul>
      <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          await api(endpoint + selected.id + "/", { method: "POST", body: { message } });
          await open(selected.id); setItems(await api(endpoint));
        });
      }}>
        <label className="grid gap-1">Где и почему возникла ошибка?
          <textarea className={field} rows={3} value={message} required minLength={3} maxLength={1800} onChange={(e) => setMessage(e.target.value)} />
        </label>
        <button type="submit" className={primary} disabled={busy}>Отправить разбор</button>
      </form>
    </article>}
    <ul className="grid max-w-3xl gap-2">{items?.map((item) => <li key={item.id}>
      <button className="desk-format w-full text-left" type="button" disabled={busy} onClick={() => run(() => open(item.id))}>
        <span>{item.title} · {item.author}</span><span>{item.reply_count}</span>
      </button>
    </li>)}</ul>
  </div>;
}
