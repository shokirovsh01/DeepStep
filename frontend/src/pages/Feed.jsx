import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import PageIntro from "../components/PageIntro";

export default function Feed() {
  const { user, loading } = useAuth();
  const username = user?.username;
  const [params] = useSearchParams();
  const author = params.get("author");
  const { hash } = useLocation();
  const { t } = useI18n();
  const [branches, setBranches] = useState([]);
  const [error, setError] = useState("");
  const [commentText, setCommentText] = useState({});
  const [commentsMap, setCommentsMap] = useState({});
  const targetId = branches.find((branch) => hash === "#solution-" + branch.id)?.id;

  useEffect(() => {
    if (!username) return;
    let active = true;
    const query = author ? "?author=" + encodeURIComponent(author) : "";
    api("/feed/" + query)
      .then(async (data) => {
        if (!active) return;
        setBranches(data);
        // load comments for each branch
        const map = {};
        for (const b of data) {
          if (!active) return;
          try {
            const comments = await api(`/branches/${b.id}/comments/`);
            map[b.id] = comments;
          } catch {
            map[b.id] = [];
          }
        }
        if (active) setCommentsMap(map);
      })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [author, username]);

  useEffect(() => {
    if (!targetId) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById("solution-" + targetId)?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [targetId]);

  async function handleLike(branchId) {
    try {
      const res = await api(`/branches/${branchId}/like/`, { method: "POST" });
      setBranches((prev) =>
        prev.map((b) => (b.id === branchId ? { ...b, likes_count: res.likes_count } : b))
      );
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddComment(branchId, e) {
    e.preventDefault();
    const text = commentText[branchId];
    if (!text || !text.trim()) return;
    try {
      const newComment = await api(`/branches/${branchId}/comments/`, {
        method: "POST",
        body: { content: text },
      });
      setCommentsMap((prev) => ({
        ...prev,
        [branchId]: [...(prev[branchId] || []), newComment],
      }));
      setCommentText((prev) => ({ ...prev, [branchId]: "" }));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {author && <Link to="/feed" className="choice-pill">← {t("nav.feed")}</Link>}
      <PageIntro title={author ? t("publicProfile.activity") + " · @" + author : t("nav.feed")}
        description={author ? undefined : t("shell.feedIntro")} tone="blue" mark="≋" />

      {loading && <p role="status" className="text-sm">{t("common.loading")}</p>}
      {!loading && !user && <Link to="/login" className="text-sm font-semibold underline">{t("shell.feedSignIn")}</Link>}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      <div className="space-y-6">
        {branches.map((branch) => (
          <div
            key={branch.id}
            id={"solution-" + branch.id}
            className="scroll-mt-24 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <Link to={"/profiles/" + encodeURIComponent(branch.username)} className="text-xs font-bold underline">
                  @{branch.username}
                </Link>
                <h2 className="font-bold text-base text-slate-900 dark:text-slate-100 mt-0.5">
                  {branch.title}
                </h2>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">
                {new Date(branch.created_at).toLocaleDateString()}
              </span>
            </div>

            {branch.approach_summary && (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {branch.approach_summary}
              </p>
            )}

            <div className="flex items-center gap-4 pt-2">
              {user?.username === branch.username && <Link className="choice-pill" to={"/peer-review?branch=" + branch.id}>Попросить проверить</Link>}
              <button
                onClick={() => handleLike(branch.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-indigo-400 transition-colors"
              >
                ❤️ {branch.likes_count} likes
              </button>
            </div>

            {/* Comments list */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Комментарии ({commentsMap[branch.id]?.length || 0})
              </h3>
              <div className="space-y-2">
                {(commentsMap[branch.id] || []).map((c) => (
                  <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-300">
                      <Link to={"/profiles/" + encodeURIComponent(c.username)} className="underline">@{c.username}</Link>
                      <span className="text-[10px] text-slate-400 font-normal">
                        {new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{c.content}</p>
                  </div>
                ))}
              </div>

              {user && (
                <form onSubmit={(e) => handleAddComment(branch.id, e)} className="flex gap-2 pt-1">
                  <input
                    value={commentText[branch.id] || ""}
                    onChange={(e) =>
                      setCommentText({ ...commentText, [branch.id]: e.target.value })
                    }
                    placeholder="Написать комментарий..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm transition-all"
                  >
                    Отправить
                  </button>
                </form>
              )}
            </div>
          </div>
        ))}

        {user && !branches.length && (
          <div className="py-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 text-slate-500">
            <p className="text-xs">Публичных решений пока нет.</p>
          </div>
        )}
      </div>
    </div>
  );
}
