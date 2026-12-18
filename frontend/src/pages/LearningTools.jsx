import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { api } from "../api/client";
import Dropdown from "../components/Dropdown";
import PageIntro from "../components/PageIntro";
import { useResultAnchor } from "../context/useResultAnchor";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

export default function LearningTools({ bookmarks = false }) {
  const { t } = useI18n();
  const { user, loading } = useAuth();

  return (
    <section className={"ds-library "+(bookmarks?"ds-saved":"ds-goals")}>
      <PageIntro title={t(bookmarks ? "nav.bookmarks" : "nav.learning-goal")}
        description={t(bookmarks ? "bookmarks.intro" : "goal.intro")} tone="blue" />
      <nav className="library-tabs" aria-label={t("learningTools.title")}>
        <NavLink to="/learning-goal" className="choice-pill" aria-pressed={!bookmarks}>{t("nav.learning-goal")}</NavLink>
        <NavLink to="/bookmarks" className="choice-pill" aria-pressed={bookmarks}>{t("nav.bookmarks")}</NavLink>
      </nav>
      {loading ? <p role="status">{t("common.loading")}</p> : !user ? (
        <Link to="/login" state={{ next: bookmarks ? "/bookmarks" : "/learning-goal" }} className="choice-pill">{t("nav.login")}</Link>
      ) : bookmarks ? <Bookmarks key={user.username} /> : <Goal key={user.username} />}
    </section>
  );
}

function Bookmarks() {
  const { t } = useI18n();
  const [items, setItems] = useState(null);
  useResultAnchor(Boolean(items));
  const [editing, setEditing] = useState(null);
  const [label, setLabel] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api("/bookmarks/").then((data) => { if (active) setItems(data); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  async function change(id, event) {
    event?.preventDefault();
    setBusy(true);
    setError(false);
    try {
      if (event) {
        const item = await api("/bookmarks/" + id + "/", { method: "PATCH", body: { label } });
        setItems((list) => list.map((old) => old.id === id ? item : old));
      } else {
        await api("/bookmarks/" + id + "/", { method: "DELETE" });
        setItems((list) => list.filter((old) => old.id !== id));
      }
      setEditing(null);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert">{t("learningTools.error")}</p>}
      {!items && !error && <p role="status">{t("common.loading")}</p>}
      {items?.length === 0 && <div className="library-empty"><p>{t("bookmarks.empty")}</p><Link to="/challenges">{t("nav.challenges")} →</Link><Link to="/my-work">{t("nav.my-work")} →</Link></div>}
      <ul className="grid md:grid-cols-2 gap-3">
        {items?.map((item) => (
          <li key={item.id} id={String(item.id)} tabIndex={-1} className="stats-card space-y-2 rounded-xl p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link className="font-semibold underline" to={(item.kind === "review" ? "/my-work/" : "/challenges/") + encodeURIComponent(item.target)}>
                {item.label || t(item.kind === "review" ? "work.review" : "nav.challenges")}
              </Link>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => { setEditing(item.id); setLabel(item.label); }}
                  className="choice-pill">{t("bookmarks.edit")}</button>
                <button type="button" disabled={busy} onClick={() => change(item.id)}
                  className="choice-pill">{t("bookmarks.remove")}</button>
              </div>
            </div>
            {editing === item.id && (
              <form className="flex flex-wrap gap-2" onSubmit={(event) => change(item.id, event)}>
                <input value={label} maxLength={140} onChange={(event) => setLabel(event.target.value)}
                  aria-label={t("bookmarks.label")} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 dark:border-slate-700" />
                <button disabled={busy} type="submit" className="gradient-btn rounded-lg px-3 py-1">{t("notes.save")}</button>
                <button disabled={busy} type="button" className="choice-pill" onClick={() => setEditing(null)}>{t("notes.cancel")}</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Goal() {
  const { t } = useI18n();
  const [categories, setCategories] = useState(null);
  const [goal, setGoal] = useState(null);
  const [slug, setSlug] = useState("");
  const [target, setTarget] = useState(5);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api("/learning-goal/"), api("/challenges/quiz/categories/", { auth: false })])
      .then(([saved, topics]) => {
        if (!active) return;
        setGoal(saved);
        setCategories(topics);
        setSlug(saved?.category.slug || topics[0]?.slug || "");
        setTarget(saved?.target || 5);
      })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError(false);
    try {
      setGoal(await api("/learning-goal/", { method: "PUT", body: { slug, target: Number(target) } }));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="library-goal space-y-4">
      {error && <p role="alert">{t("learningTools.error")}</p>}
      {!categories && !error && <p role="status">{t("common.loading")}</p>}
      {goal && (
        <div className="stats-card space-y-2 rounded-xl p-4">
          <h2 className="font-bold">{goal.category.name}</h2>
          <p className="tabular-nums">{Math.min(goal.progress, goal.target)} / {goal.target} · {t(goal.progress >= goal.target ? "goal.completed" : "goal.inProgress")}</p>
          <progress className="stats-progress block h-2 w-full" max={goal.target} value={Math.min(goal.progress, goal.target)}
            aria-label={t("goal.progress")} />
          <div className="flex flex-wrap gap-2 pt-2">
            <Link className="choice-pill" to="/daily">{t("daily.title")}</Link>
            <Link className="choice-pill" to="/my-work/mistakes">{t("mistakes.title")}</Link>
          </div>
        </div>
      )}
      {categories?.length > 0 && (
        <form onSubmit={save} className="stats-card flex flex-wrap items-end gap-3 rounded-xl p-4">
          <div className="grid gap-1 text-sm">
            <span>{t("quiz.category")}</span>
            <Dropdown label={t("quiz.category")} value={slug} onChange={setSlug}
              options={categories.map((item) => ({ value: item.slug, label: item.name }))} />
          </div>
          <label className="grid gap-1 text-sm">{t("goal.target")}
            <input required min={3} max={50} type="number" value={target} onChange={(event) => setTarget(event.target.value)}
              className="w-24 rounded-lg border border-slate-300 p-2 dark:border-slate-700" />
          </label>
          <button disabled={busy || !slug} type="submit" className="gradient-btn rounded-lg px-3 py-2">{t("goal.save")}</button>
        </form>
      )}
    </div>
  );
}
