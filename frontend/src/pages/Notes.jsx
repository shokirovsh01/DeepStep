import {useCatalog} from "../components/useCatalog";
import LearningIcon from "../components/LearningIcon";
import { useEffect, useState, useRef } from "react";
import { Navigate } from "react-router-dom";
import { api } from "../api/client";
import { useResultAnchor } from "../context/useResultAnchor";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import PageIntro from "../components/PageIntro";

export default function Notes() {
  const { user, loading } = useAuth();
  const { t,lang } = useI18n();
  const {matches,bar}=useCatalog();
  const field=useRef(null);
  const search=lang==="en"?"Search notes":lang==="tg"?"Ҷустуҷӯи қайдҳо":"Найти заметку";

  const [notes, setNotes] = useState([]);
  const [loaded, setLoaded] = useState(false);
  useResultAnchor(loaded);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    api("/notes/")
      .then((data) => {
        setNotes(data);
        setLoaded(true);
      })
      .catch((err) => setError(err.message));
  }, [user]);

  if (loading) return <p className="text-slate-500 py-8 text-center">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  const visible=notes.filter(note=>matches(note.title,note.content));

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    try {
      if (editingId) {
        const data = await api(`/notes/${editingId}/`, {
          method: "PATCH",
          body: { title, content },
        });
        setNotes((prev) => prev.map((n) => (n.id === editingId ? data : n)));
      } else {
        const data = await api("/notes/", {
          method: "POST",
          body: { title, content },
        });
        setNotes((prev) => [data, ...prev]);
      }
      bar.setQuery("");
      setTitle("");
      setContent("");
      setEditingId(null);
    } catch (err) {
      setError(err.message);
    }
  }

  function startEdit(note) {
    setEditingId(note.id);
    field.current?.focus();
    setTitle(note.title);
    setContent(note.content);
  }

  function cancelEdit() {
    setEditingId(null);
    setTitle("");
    setContent("");
  }

  async function handleDelete(id) {
    setError("");
    try {
      await api(`/notes/${id}/`, { method: "DELETE" });
      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (editingId === id) cancelEdit();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="ds-library ds-notes">
      <PageIntro title={t("notes.title")} description={t("notes.subtitle")} tone="gold" mark="✎" />

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      <div className="library-desk">
      <form
        onSubmit={handleSubmit}
        className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-xs space-y-3"
      >
        <h2 className="font-bold text-xs text-slate-400 uppercase tracking-wider">
          {t(editingId ? "notes.edit" : "notes.create")}
        </h2>
        <input
          ref={field} aria-label={t("notes.titleField")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("notes.titleField")}
          required
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
        />
        <textarea
          aria-label={t("notes.contentField")}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={t("notes.contentField")}
          required
          rows={4}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
        />
        <div className="flex items-center gap-2 pt-1">
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm shadow-indigo-500/20 transition-all"
          >
            {editingId ? t("notes.save") : t("notes.add")}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={cancelEdit}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold text-xs transition-colors"
            >
              {t("notes.cancel")}
            </button>
          )}
        </div>
      </form>

      <div className="library-list">
        {notes.length>0&&<div className="catalog-search">
          <LearningIcon name="search" bare/>
          <input type="search" aria-label={search} placeholder={search} value={bar.query} onChange={e=>bar.setQuery(e.target.value)}/>
          <output>{visible.length} / {notes.length}</output>
        </div>}
        {notes.length>0&&!visible.length&&<p role="status">{lang==="en"?"No matches":lang==="tg"?"Чизе ёфт нашуд":"Ничего не найдено"}</p>}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {visible.map((note) => (
          <div
            key={note.id}
            id={String(note.id)}
            tabIndex={-1}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-xs flex flex-col justify-between space-y-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">{note.title}</h3>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => startEdit(note)}
                    title={t("notes.edit")}
                    className="p-1 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDelete(note.id)}
                    title={t("notes.delete")}
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs whitespace-pre-wrap text-slate-600 dark:text-slate-300 leading-relaxed">
                {note.content}
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 font-medium">
              {new Date(note.updated_at).toLocaleString()}
            </div>
          </div>
        ))}

        {!notes.length && loaded && (
          <div className="col-span-full py-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 text-slate-500">
            <svg className="w-10 h-10 mx-auto text-slate-400 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            <p className="text-xs">{t("notes.empty")}</p>
          </div>
        )}
      </div>
      </div></div>
    </div>
  );
}
