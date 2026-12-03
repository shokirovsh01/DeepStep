import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useI18n } from "../context/useI18n";

const card = "stats-card rounded-xl p-4";
const field = "rounded-lg border border-slate-400 px-3 py-2";
const failure = "Не удалось выполнить действие. Попробуй ещё раз.";

export function PublishWork({ work, username }) {
  const { t } = useI18n();
  const [entry, setEntry] = useState(null);
  const [title, setTitle] = useState(() => t("study." + work.subject));
  const [caption, setCaption] = useState("");
  const [previous, setPrevious] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endpoint = "/portfolio/work/" + work.id + "/";

  useEffect(() => {
    const controller = new AbortController();
    api(endpoint, { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      if (data) { setEntry(data); setTitle(data.title); setCaption(data.caption); setPrevious(Boolean(data.previous)); }
      setLoaded(true);
    }).catch(() => { if (!controller.signal.aborted) setError(failure); });
    return () => controller.abort();
  }, [endpoint]);

  async function change(method) {
    setBusy(true); setError("");
    try {
      const data = await api(endpoint, { method, body: method === "PUT" ? {
        title, caption, include_previous: previous,
      } : undefined });
      setEntry(data);
    } catch (error) { setError(typeof error.data?.detail === "string" ? error.data.detail : failure); }
    finally { setBusy(false); }
  }

  return <details className={card}>
    <summary className="cursor-pointer font-bold">Портфолио в профиле</summary>
    {error && <p className="mt-2" role="alert">{error}</p>}
    {loaded && <form className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); change("PUT"); }}>
      <p>После публикации другие пользователи DeepStep увидят текст условия и решения. Фотографии и разбор остаются в личных работах.</p>
      <label className="grid gap-1">Заголовок <input className={field} maxLength={120} value={title} required onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="grid gap-1">Публичный комментарий <textarea className={field} maxLength={500} rows={2}
        value={caption} onChange={(event) => setCaption(event.target.value)} /></label>
      {work.previous && <label className="flex gap-2"><input type="checkbox" checked={previous}
        onChange={(event) => setPrevious(event.target.checked)} />Показывать текст предыдущей версии рядом</label>}
      <div className="choice-pills">
        <button type="submit" className="gradient-btn rounded-lg px-4 py-2" disabled={busy}>{entry ? "Обновить публикацию" : "Опубликовать в профиле"}</button>
        {entry && <>
          <button type="button" className="choice-pill" disabled={busy} onClick={() => change("DELETE")}>Скрыть из профиля</button>
          <Link className="choice-pill" to={"/profiles/" + encodeURIComponent(username) + "#portfolio"}>Открыть профиль</Link>
        </>}
      </div>
    </form>}
  </details>;
}

export function ProfilePortfolio({ username }) {
  const { t } = useI18n();
  const [items, setItems] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    api("/profiles/" + encodeURIComponent(username) + "/portfolio/", { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setItems(data); })
      .catch(() => {});
    return () => controller.abort();
  }, [username]);
  useEffect(() => {
    if (items?.length && window.location.hash === "#portfolio") document.getElementById("portfolio")?.scrollIntoView({ block: "start" });
  }, [items]);
  if (!items?.length) return null;
  return <section className="member-section space-y-3" id="portfolio">
    <h2 className="text-lg font-bold">Портфолио</h2>
    {items.map((item) => <details className={card} key={item.id}>
      <summary className="cursor-pointer break-words font-bold">{item.title} · {t("study." + item.subject)}</summary>
      {item.caption && <p className="mt-2 whitespace-pre-wrap break-words">{item.caption}</p>}
      <div className={"mt-3 grid gap-3" + (item.previous ? " sm:grid-cols-2" : "")}>
        {item.previous && <PortfolioVersion label="Первая версия" version={item.previous} />}
        <PortfolioVersion label={item.previous ? "Исправленная версия" : "Решение"} version={item.current} />
      </div>
    </details>)}
  </section>;
}

function PortfolioVersion({ label, version }) {
  return <div className="min-w-0 space-y-1 rounded-lg border border-slate-400 p-3">
    <h3 className="font-bold">{label}</h3>
    {version.task && <p className="whitespace-pre-wrap break-words text-sm">{version.task}</p>}
    {version.solution && <p className="whitespace-pre-wrap break-words">{version.solution}</p>}
  </div>;
}
