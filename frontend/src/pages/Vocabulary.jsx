import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { sameWord } from "./vocabularyCard";

const panel = "stats-card rounded-xl p-4";
const primary = "gradient-btn rounded-lg px-4 py-2";

export function SaveVocabulary({ payload }) {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  if (!payload || !user) return null;
  return <span className="inline-flex items-center gap-2">
    <button type="button" className="choice-pill" disabled={status === "saving" || status === "saved"}
      aria-label={"Сохранить в словарь: " + payload.word} onClick={async () => {
        setStatus("saving");
        try {
          await api("/practice/vocabulary/", { method: "POST", body: payload });
          setStatus("saved");
        } catch { setStatus("failed"); }
      }}>
      {status === "saved" ? "В словаре" : status === "saving" ? "Сохраняю…" : "В словарь"}
    </button>
    {status === "failed" && <span role="alert">Не удалось сохранить.</span>}
  </span>;
}

export default function Vocabulary({ lang }) {
  const { user, loading } = useAuth();
  if (loading) return <p role="status">Загрузка…</p>;
  if (!user) return <section className={panel}>
    <p>Войди, чтобы хранить слова в аккаунте и повторять их на разных устройствах.</p>
    <Link className="choice-pill mt-3 inline-flex" to="/login" state={{ next: "/vocabulary" }}>Войти</Link>
  </section>;
  return <WordList key={user.username + ":" + lang} lang={lang} />;
}

function WordList({ lang }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    api("/practice/vocabulary/", { signal: request.signal })
      .then((value) => { if (!request.signal.aborted) setData(value); })
      .catch(() => { if (!request.signal.aborted) setError(true); });
    return () => request.abort();
  }, []);

  async function update(id, method, body) {
    setBusy(true); setError(false);
    try {
      await api("/practice/review-cards/" + id + "/", { method, body });
      setData(await api("/practice/vocabulary/"));
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  const items = data?.items.filter((item) => item.language === lang) || [];
  const due = items.filter((item) => item.due_on <= data.date);
  return <div className="max-w-3xl space-y-4">
    {!data && !error && <p role="status">Загрузка…</p>}
    {error && <p role="alert">Не удалось загрузить словарь или выполнить действие. Попробуй ещё раз.</p>}
    {data && <>
      <div className="flex flex-wrap items-center gap-2">
        <strong>К повторению · {due.length}</strong>
        <Link to="/language-check" className="choice-pill">Проверить текст и сохранить слова</Link>
      </div>
      {due.length ? <WordPractice key={due[0].id} item={due[0]} busy={busy}
        onReview={(remembered) => update(due[0].id, "PATCH", { remembered })} /> :
        <p>{items.length ? "На сегодня всё. Новые даты видны в списке." : "Пока слов нет. Сохрани первое из проверки текста."}</p>}
      {!!items.length && <details className={panel}>
        <summary className="cursor-pointer font-bold">Сохранённые слова · {items.length}</summary>
        <ul className="mt-3 space-y-2">{items.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-400 pt-2">
          <div><strong>{item.word}</strong><p className="text-sm">Повтор · <time dateTime={item.due_on}>{item.due_on}</time></p></div>
          <button type="button" className="choice-pill" disabled={busy}
            aria-label={"Удалить " + item.word} onClick={() => update(item.id, "DELETE")}>Удалить</button>
        </li>)}</ul>
      </details>}
    </>}
  </div>;
}

function WordPractice({ item, busy, onReview }) {
  const [guess, setGuess] = useState("");
  const [result, setResult] = useState(null);
  return <section className={panel + " space-y-3"}>
    <h2 className="text-lg font-bold">Вставь пропущенное слово</h2>
    <p className="whitespace-pre-wrap break-words">{item.example}</p>
    <form className="flex flex-wrap gap-2" onSubmit={(event) => {
      event.preventDefault();
      if (!result && guess.trim()) setResult({ correct: sameWord(guess, item.word) });
    }}>
      <input className="min-w-0 flex-1 rounded-lg border border-slate-400 px-3 py-2" value={guess} autoComplete="off"
        autoCapitalize="off" spellCheck={false} aria-label="Пропущенное слово" maxLength={90} readOnly={Boolean(result)}
        onChange={(event) => setGuess(event.target.value)} />
      {!result && <button className={primary} type="submit" disabled={!guess.trim()}>Проверить слово</button>}
    </form>
    {result ? <div className="space-y-2" role="status">
      <p><strong>{result.correct ? "Верно." : "Ответ"}</strong> {item.word}</p>
      {item.rule && <p className="break-words">{item.rule}</p>}
      <button type="button" className={primary} disabled={busy} onClick={() => onReview(result.correct)}>Сохранить результат</button>
    </div> : <button className="choice-pill" type="button" onClick={() => setResult({ correct: false })}>Показать ответ</button>}
  </section>;
}
