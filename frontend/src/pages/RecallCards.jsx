import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { offlineCards, queuedReview, rememberCards, syncReviews } from "../api/offlineCards";
import PageIntro from "../components/PageIntro";
import { useResultAnchor } from "../context/useResultAnchor";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const endpoint = "/practice/review-cards/";
const field = "rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700";
const blank = { topic: "", prompt: "", answer: "" };

export default function RecallCards() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  return (
    <section className="space-y-5">
      <PageIntro title={t("nav.review-cards")} description={t("recall.intro")} />
      {loading ? <p role="status">{t("common.loading")}</p> : !user ? (
        <Link to="/login" state={{ next: "/review-cards" }} className="choice-pill">{t("nav.login")}</Link>
      ) : <Cards key={user.username} username={user.username} />}
    </section>
  );
}

function Cards({ username }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const target = useResultAnchor(Boolean(data));
  const [draft, setDraft] = useState(blank);
  const [reveal, setReveal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        await syncReviews(username);
        const data = await api(endpoint);
        if (active) { rememberCards(username, data); setData(data); setOffline(false); setError(false); }
      } catch (error) {
        if (!active) return;
        const cached = error instanceof TypeError ? offlineCards(username) : null;
        setOffline(error instanceof TypeError);
        if (cached) { setData(cached); setError(false); }
        else setError(true);
      }
    }
    refresh();
    window.addEventListener("online", refresh);
    return () => { active = false; window.removeEventListener("online", refresh); };
  }, [username]);

  async function change(path, method, body) {
    setBusy(true);
    setError(false);
    try {
      await api(endpoint + path, { method, body });
      const loaded = await api(endpoint);
      rememberCards(username, loaded);
      setData(loaded);
      setOffline(false);
      setReveal(null);
      if (!path && method === "POST") setDraft(blank);
    } catch (failure) {
      const cached = method === "PATCH" && failure instanceof TypeError
        ? queuedReview(username, Number.parseInt(path, 10), body.remembered) : null;
      if (cached) { setData(cached); setOffline(true); setReveal(null); }
      else setError(true);
    } finally {
      setBusy(false);
    }
  }

  const next = data?.items.find((item) => item.due_on <= data.date);
  return (
    <div className="max-w-3xl space-y-4">
      {error && <p role="alert">{t("practice.error")}</p>}
      {offline && <p role="status">Офлайн. Ответы синхронизируются после подключения.</p>}
      {!data && !error && <p role="status">{t("common.loading")}</p>}
      {data && <>
        <div className="flex flex-wrap items-center gap-3">
          <button className="choice-pill" type="button" disabled={busy || offline} onClick={() => change("import/", "POST")}>
            {t("recall.import")}
          </button>
          <p className="font-semibold">{t("recall.due")} · {data.due}</p>
        </div>
        {next ? (
          <article className="stats-card space-y-3 rounded-xl p-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">{next.topic}</p>
            <h2 className="break-words text-xl font-bold">{next.prompt}</h2>
            {reveal === next.id ? <>
              <p className="whitespace-pre-wrap break-words">{next.answer}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="gradient-btn rounded-lg px-3 py-2" disabled={busy}
                  onClick={() => change(next.id + "/", "PATCH", { remembered: true })}>{t("recall.remembered")}</button>
                <button type="button" className="choice-pill" disabled={busy}
                  onClick={() => change(next.id + "/", "PATCH", { remembered: false })}>{t("recall.forgot")}</button>
              </div>
            </> : <button type="button" className="choice-pill" onClick={() => setReveal(next.id)}>{t("recall.reveal")}</button>}
          </article>
        ) : <p>{t("recall.clear")}</p>}
        <details className="stats-card rounded-xl p-4">
          <summary className="cursor-pointer font-semibold">{t("recall.create")}</summary>
          <form className="mt-3 grid gap-2" onSubmit={(event) => { event.preventDefault(); change("", "POST", draft); }}>
            <label className="grid gap-1">{t("recall.topic")}
              <input className={field} required maxLength={120} value={draft.topic}
                onChange={(event) => setDraft({ ...draft, topic: event.target.value })} />
            </label>
            <label className="grid gap-1">{t("quiz.question")}
              <textarea className={field} required maxLength={500} rows={2} value={draft.prompt}
                onChange={(event) => setDraft({ ...draft, prompt: event.target.value })} />
            </label>
            <label className="grid gap-1">{t("recall.answer")}
              <textarea className={field} required maxLength={1600} rows={3} value={draft.answer}
                onChange={(event) => setDraft({ ...draft, answer: event.target.value })} />
            </label>
            <button className="gradient-btn w-fit rounded-lg px-3 py-2" disabled={busy || offline} type="submit">{t("notes.save")}</button>
          </form>
        </details>
        {data.items.length > 0 && (
          <details key={target} open={target ? true : undefined} className="stats-card rounded-xl p-4">
            <summary className="cursor-pointer font-semibold">{t("recall.collection")}</summary>
            <ul className="mt-3 grid gap-2">
              {data.items.map((item) => (
                <li key={item.id} id={String(item.id)} tabIndex={-1} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 dark:border-slate-700">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{item.prompt}</p>
                    <p className="text-xs">{item.topic} · <time dateTime={item.due_on}>{item.due_on}</time></p>
                  </div>
                  <button type="button" className="choice-pill" disabled={busy || offline} onClick={() => change(item.id + "/", "DELETE")}>
                    {t("bookmarks.remove")}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </>}
    </div>
  );
}
