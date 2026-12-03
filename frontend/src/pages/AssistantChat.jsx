import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const files = ".txt,.md,.csv,.json,.py,.js,.ts,.html,.css,.xml,.log,.docx,.pdf,.jpg,.jpeg,.png,.webp";

export default function AssistantChat() {
  const { user, loading } = useAuth();
  const { lang, t } = useI18n();
  const { threadId } = useParams();
  const navigate = useNavigate();
  const [threads, setThreads] = useState([]);
  const [loaded, setLoaded] = useState(null);
  const [question, setQuestion] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(null);
  const fileInput = useRef(null);
  const scrollTarget = useRef(null);
  const username = user?.username;
  const key = username + ":" + threadId;
  const path = "/assistant/" + encodeURIComponent(threadId || "") + "/";
  const thread = loaded?.key === key ? loaded.data : null;
  const turnCount = thread?.turn_count;

  useEffect(() => {
    if (!username) return;
    let active = true;
    api("/assistant/")
      .then((items) => { if (active) setThreads(items); })
      .catch(() => { if (active) setError("chat.error"); });
    if (threadId) {
      api(path).then((data) => { if (active) setLoaded({ key, data }); })
        .catch(() => { if (active) setError("chat.error"); });
    }
    return () => { active = false; };
  }, [key, path, threadId, username]);

  useEffect(() => {
    if (turnCount || pending) scrollTarget.current?.scrollIntoView({ block: "nearest" });
  }, [turnCount, pending]);

  async function createChat() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const data = await api("/assistant/", { method: "POST" });
      navigate("/assistant/" + data.id);
    } catch {
      setError("chat.error");
    } finally {
      setPending(false);
    }
  }

  function selectFile(file) {
    requestId.current = null;
    setError("");
    if (file && file.size > 5 * 1024 * 1024) {
      setError("chat.badFile");
      if (fileInput.current) fileInput.current.value = "";
      setAttachment(null);
      return;
    }
    setAttachment(file);
    if (!file && fileInput.current) fileInput.current.value = "";
  }

  async function send(event) {
    event.preventDefault();
    if (pending || !thread || (!question.trim() && !attachment)) return;
    setPending(true);
    setError("");
    requestId.current ||= crypto.randomUUID();
    const body = new FormData();
    body.set("question", question.trim());
    body.set("locale", lang);
    body.set("turn_count", thread.turn_count);
    body.set("request_id", requestId.current);
    if (attachment) body.set("attachment", attachment);
    try {
      const message = await api(path + "messages/", { method: "POST", body });
      if (!thread.turns.some((turn) => turn.id === message.id)) {
        const title = thread.title || (message.question.split("\n")[0] || message.attachment_name).slice(0, 100);
        const next = { ...thread, title, turn_count: thread.turn_count + 1, turns: [...thread.turns, message] };
        setLoaded({ key, data: next });
        setThreads((items) => [next, ...items.filter((item) => item.id !== next.id)]);
      }
      setQuestion("");
      selectFile(null);
    } catch (failure) {
      if (failure.data?.code === "chat_changed") {
        setError("chat.changed");
        requestId.current = null;
        api(path).then((data) => setLoaded({ key, data })).catch(() => {});
      } else if (failure.data?.attachment) setError("chat.badFile");
      else if (failure.data?.code === "study_not_configured") setError("study.notConfigured");
      else if (failure.status === 429) setError("practice.limit");
      else setError("chat.error");
    } finally {
      setPending(false);
    }
  }

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <PageIntro title={t("chat.title")} description={t("chat.subtitle")} />
      <div className="assistant-layout">
        <aside className="assistant-side">
          <button type="button" onClick={createChat} disabled={pending} className="gradient-btn w-full rounded-xl px-4 py-2 text-sm disabled:opacity-50">{t("chat.new")}</button>
          {threads.length > 0 && <nav aria-label={t("chat.history")} className="assistant-history">
            {threads.map((item) => (
              <Link key={item.id} to={"/assistant/" + item.id} aria-current={String(item.id) === threadId ? "page" : undefined}
                className="block truncate rounded-lg px-3 py-2 text-sm">{item.title || t("chat.new")}</Link>
            ))}
          </nav>}
        </aside>
        <div className="assistant-main">
          {!threadId && <p className="p-6 text-sm">{t("chat.start")}</p>}
          {threadId && !thread && !error && <p role="status" className="p-6">{t("common.loading")}</p>}
          {thread && (
            <>
              <div className="assistant-messages" aria-live="polite">
                {thread.turns.map((turn) => (
                  <div key={turn.id} className="contents">
                    <article className="assistant-message assistant-user">
                      {turn.question && <p>{turn.question}</p>}
                      {turn.attachment_name && <small className="block font-semibold">{turn.attachment_name}</small>}
                    </article>
                    <article className="assistant-message assistant-reply">
                      <p className="mb-1 text-xs font-bold">{t("chat.title")}</p>
                      <p>{turn.answer}</p>
                    </article>
                  </div>
                ))}
                {!thread.turns.length && <p className="text-sm">{t("chat.start")}</p>}
                {pending && <p role="status" className="assistant-message assistant-reply">{t("chat.thinking")}</p>}
                <div ref={scrollTarget} />
              </div>
              <form onSubmit={send} className="assistant-compose">
                <label className="sr-only" htmlFor="assistant-question">{t("chat.input")}</label>
                <textarea id="assistant-question" rows={3} maxLength={8000} value={question} disabled={pending}
                  placeholder={t("chat.input")} onChange={(event) => {
                    requestId.current = null;
                    setQuestion(event.target.value);
                  }} className="w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <label className="choice-pill cursor-pointer focus-within:ring-2">
                      {t("chat.attach")}
                      <input ref={fileInput} type="file" accept={files} disabled={pending} className="sr-only"
                        onChange={(event) => selectFile(event.target.files[0])} />
                    </label>
                    {attachment && (
                      <button type="button" onClick={() => selectFile(null)} disabled={pending} className="max-w-56 truncate text-xs underline"
                        aria-label={t("chat.remove") + " " + attachment.name}>{attachment.name} ×</button>
                    )}
                  </div>
                  <button type="submit" disabled={pending || (!question.trim() && !attachment)}
                    className="gradient-btn rounded-xl px-4 py-2 text-sm disabled:opacity-50">{t("chat.send")}</button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{t("chat.files")}</p>
              </form>
            </>
          )}
          {error && <p role="alert" className="p-3 text-sm text-rose-700 dark:text-rose-300">{t(error)}</p>}
        </div>
      </div>
    </section>
  );
}
