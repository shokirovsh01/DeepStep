import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import BookmarkButton from "../components/BookmarkButton";
import WrittenComparison from "../components/WrittenComparison";
import LessonLink from "../components/LessonLink";

function getDifficultyBadge(diff) {
  switch (diff?.toLowerCase()) {
    case "easy":
      return "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60";
    case "medium":
      return "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/60";
    case "hard":
      return "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/60";
    default:
      return "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700";
  }
}

function ReviewBlock({ review }) {
  const { t } = useI18n();
  if (!review) return null;
  if (review.status === "demo") {
    return <p className="text-sm text-amber-600">{t("detail.reviewDemo")}</p>;
  }

  return (
    <div className="review-enter mt-4 rounded-xl border border-indigo-200 dark:border-indigo-900/60 p-4 bg-indigo-50/50 dark:bg-indigo-950/30 text-sm space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-indigo-100 dark:border-indigo-900/50 pb-2">
        <span className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
          <svg className="w-4 h-4 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {t("detail.reviewSummary")}
        </span>
        {review.score !== null && review.score !== undefined && (
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white font-bold text-xs">
            {t("detail.reviewScore")}: {review.score}
          </span>
        )}
      </div>

      {review.verdict && (
        <p className="font-semibold text-indigo-800 dark:text-indigo-200">{t("study.verdict." + review.verdict)}</p>
      )}
      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{review.summary}</p>
      {review.xp_earned > 0 && <p className="text-sm font-semibold">+{review.xp_earned} XP</p>}

      {review.strengths && (
        <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300">
          <strong className="block mb-0.5">{t("detail.reviewStrengths")}:</strong>
          {review.strengths}
        </div>
      )}

      {review.improvements && (
        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300">
          <strong className="block mb-0.5">{t("detail.reviewImprovements")}:</strong>
          {review.improvements}
        </div>
      )}

      {["partial", "incorrect"].includes(review.verdict) &&
        <LessonLink details={[review.improvements, review.summary, review.next_step_hint].join(" ")} />}

      {review.next_step_hint && (
        <div className="p-2.5 rounded-lg bg-indigo-100/60 dark:bg-indigo-900/40 text-xs text-indigo-900 dark:text-indigo-200">
          <strong className="block mb-0.5">{t("detail.reviewNextStep")}:</strong>
          {review.next_step_hint}
        </div>
      )}

      {!!review.criterion_feedbacks?.length && (
        <div className="pt-2 space-y-1.5 border-t border-indigo-100 dark:border-indigo-900/50">
          {review.criterion_feedbacks.map((item) => (
            <div key={item.id} className="flex items-start gap-2 text-xs">
              <span className={item.passed ? "text-emerald-500 font-bold" : "text-rose-500 font-bold"}>
                {item.passed ? "✓" : "✕"}
              </span>
              <span className="text-slate-700 dark:text-slate-300">
                <strong>{item.criterion_title}</strong> ({item.criterion_max_score} max): {item.comment}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function VersionItem({ version, source, automatic, onReview, onRevise, editing }) {
  const { t } = useI18n();
  const [manualReview, setReview] = useState(null);
  const review = manualReview || automatic?.review;
  const checked = review && review.status !== "demo";
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const displayMessage = message ?? automatic?.message;

  async function showReview() {
    setBusy(true);
    setMessage("");
    try {
      const data = await onReview(version.id, "get");
      setReview(data);
      if (!data) setMessage(t("detail.reviewEmpty"));
    } catch (err) {
      setMessage(err.data?.code === "review_unavailable" ? t("detail.reviewUnavailable") : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function startReview() {
    setBusy(true);
    setMessage("");
    try {
      const data = await onReview(version.id, "post");
      setReview(data);
    } catch (err) {
      setMessage(err.data?.code === "review_unavailable" ? t("detail.reviewUnavailable") : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li id={"version-" + version.id} className="scroll-mt-24 rounded-xl border border-slate-200/80 dark:border-slate-800/80 p-4 bg-slate-50/50 dark:bg-slate-950/50 space-y-3">
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-bold">
            v{version.version_number}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
            {checked ? "reviewed" : version.status}
          </span>
        </div>
        <span className="text-slate-400">
          {new Date(version.created_at).toLocaleString()}
        </span>
      </div>

      {version.code_or_answer && !(checked && source) && (
        <pre className="whitespace-pre-wrap text-xs font-mono bg-slate-900 text-slate-100 rounded-lg p-3 overflow-x-auto shadow-inner">
          {version.code_or_answer}
        </pre>
      )}
      {version.has_solution_photo && <p className="text-xs font-semibold">{t("study.photoAttached")}</p>}

      {version.notes && (
        <p className="text-xs text-slate-500 italic">
          {t("detail.versionNotesLabel")}: {version.notes}
        </p>
      )}

      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={showReview}
          disabled={busy || automatic?.pending}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
        >
          {t("detail.reviewShow")}
        </button>
        <button
          onClick={startReview}
          disabled={busy || automatic?.pending}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-xs transition-colors disabled:opacity-50"
        >
          {t("detail.reviewRun")}
        </button>
      </div>

      {(busy || automatic?.pending) && <p role="status" className="text-xs">{t("study.reviewing")}</p>}
      {displayMessage && <p role="status" className="text-xs text-slate-500">{displayMessage}</p>}
      <ReviewBlock review={review} />
      {checked && source && <WrittenComparison source={source} version={version} review={review} />}
      {checked && (
        <button
          type="button"
          disabled={editing}
          onClick={() => onRevise(version)}
          className="rounded-lg border border-indigo-400 px-3 py-2 text-sm font-semibold text-indigo-800 disabled:opacity-50 dark:text-indigo-200"
        >
          {t("revision.edit")}
        </button>
      )}
    </li>
  );
}

function BranchCard({ branch, onReview }) {
  const { t } = useI18n();
  const [versions, setVersions] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [code, setCode] = useState("");
  const [source, setSource] = useState(null);
  const [keepPhoto, setKeepPhoto] = useState(false);
  const [automatic, setAutomatic] = useState(null);
  const editor = useRef(null);
  const upload = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [sending, setSending] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api(`/branches/${branch.id}/versions/`)
      .then((data) => {
        if (active) {
          setVersions(data);
          setLoaded(true);
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [branch.id]);

  function editDraft(version) {
    setSource(version);
    setKeepPhoto(Boolean(version?.has_solution_photo));
    setCode(version?.code_or_answer || "");
    setNotes(version?.notes || "");
    setPhoto(null);
    setError("");
    if (upload.current) upload.current.value = "";
    if (version) {
      editor.current?.focus({ preventScroll: true });
      editor.current?.scrollIntoView({ block: "center" });
    }
  }

  async function handleCreateVersion(event) {
    event.preventDefault();
    if (sending || (!code.trim() && !photo && !keepPhoto)) return;
    let body = { code_or_answer: code, notes, status: "submitted" };
    if (source) {
      body.revised_from = source.id;
      body.keep_previous_photo = keepPhoto;
    }
    if (photo) {
      const fields = new FormData();
      for (const [key, value] of Object.entries(body)) fields.set(key, value);
      fields.set("solution_photo", photo);
      body = fields;
    }
    setError("");
    setSending(true);
    try {
      const version = await api("/branches/" + branch.id + "/versions/", { method: "POST", body });
      if (source) setAutomatic({ id: version.id, pending: true });
      setVersions((current) => [...current.filter((item) => item.id !== version.id), version]);
      setLoaded(true);
      editDraft(null);
      if (source) {
        requestAnimationFrame(() => document.getElementById("version-" + version.id)?.scrollIntoView({ block: "start" }));
        try {
          const review = await onReview(version.id, "post");
          setAutomatic({ id: version.id, review });
        } catch (err) {
          const message = err.data?.code === "review_unavailable" ? t("revision.savedReviewUnavailable") : err.message;
          setAutomatic({ id: version.id, message });
        }
      }
    } catch (err) {
      setError(err.data?.solution_photo ? t("study.invalidPhoto") : err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-4 shadow-xs">
      <div>
        <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">{branch.title}</h3>
        {branch.approach_summary && (
          <p className="text-xs text-slate-500 mt-1">{branch.approach_summary}</p>
        )}
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}

      <ul className="space-y-3">
        {versions.map((version) => (
          <VersionItem
            key={version.id}
            version={version}
            source={versions.find((item) => item.id === version.revised_from)}
            automatic={automatic?.id === version.id ? automatic : null}
            onReview={onReview}
            onRevise={editDraft}
            editing={sending}
          />
        ))}
        {!versions.length && loaded && (
          <li className="text-xs text-slate-500 italic py-2">{t("detail.versionsEmpty")}</li>
        )}
      </ul>

      {/* New Version Form */}
      <form onSubmit={handleCreateVersion} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {source ? t("revision.editing") + " v" + source.version_number : t("detail.versionSubmit")}
          </label>
          <textarea
            ref={editor}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("detail.versionPlaceholder")}
            rows={4}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-100 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
          />
        </div>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t("detail.versionNotes")}
          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
        />
        <label className="block text-sm text-slate-600 dark:text-slate-300">
          {t("study.solutionPhoto")}
          <input ref={upload} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files[0] || null)} className="mt-1 block max-w-full text-xs" />
        </label>
        {source?.has_solution_photo && !photo && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={keepPhoto} onChange={(event) => setKeepPhoto(event.target.checked)} />
            {t("revision.keepPhoto")}
          </label>
        )}
        <button
          type="submit"
          disabled={sending || (!code.trim() && !photo && !keepPhoto)}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-sm shadow-indigo-500/20 transition-all disabled:opacity-50"
        >
          {t(source ? "revision.submit" : "detail.versionSubmit")}
        </button>
        {source && (
          <button type="button" disabled={sending} onClick={() => editDraft(null)} className="ml-3 text-sm underline disabled:opacity-50">
            {t("games.cancel")}
          </button>
        )}
      </form>
    </div>
  );
}

export default function ChallengeDetail() {
  const { slug } = useParams();
  const { user, setUser, loading: authLoading } = useAuth();
  const { t } = useI18n();

  const [challenge, setChallenge] = useState(null);
  const [branches, setBranches] = useState([]);
  const [title, setTitle] = useState("");
  const [approach, setApproach] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/challenges/${slug}/`)
      .then(setChallenge)
      .catch((err) => setError(err.message));
  }, [slug]);

  const loadBranches = useCallback(() => {
    if (!user) return;
    api(`/challenges/${slug}/branches/`)
      .then(setBranches)
      .catch((err) => setError(err.message));
  }, [slug, user]);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  async function handleCreateBranch(event) {
    event.preventDefault();
    setError("");
    try {
      await api(`/challenges/${slug}/branches/`, {
        method: "POST",
        body: { title, approach_summary: approach },
      });
      setTitle("");
      setApproach("");
      loadBranches();
    } catch (err) {
      setError(err.message);
    }
  }

  const reviewRequests = useRef(new Set());
  useEffect(() => {
    const active = reviewRequests.current;
    return () => {
      active.forEach((request) => request.abort());
      active.clear();
    };
  }, [slug, user?.username]);

  async function handleReview(versionId, action) {
    const path = `/versions/${versionId}/review/`;
    const request = new AbortController();
    const active = reviewRequests.current;
    active.add(request);
    const { signal } = request;
    try {
      let review = await api(path, { method: action === "post" ? "POST" : "GET", signal });
      const deadline = Date.now() + 6 * 60_000;
      while (review.status === "queued" || review.status === "running") {
        if (Date.now() >= deadline) throw new ApiError(503, { code: "review_unavailable" });
        await new Promise((resolve) => setTimeout(resolve, 2000));
        if (signal.aborted) return null;
        review = await api(path, { signal });
      }
      if (review.xp_earned > 0) {
        api("/users/me/", { signal })
          .then((profile) => setUser((current) => current?.username === profile.username ? profile : current))
          .catch(() => {});
      }
      return review;
    } catch (err) {
      if (signal.aborted || (action === "get" && err.status === 404)) return null;
      throw err;
    } finally {
      active.delete(request);
    }
  }

  if (error) return <p className="text-rose-600 font-medium">{error}</p>;
  if (!challenge) return <p className="text-slate-500 py-8 text-center">{t("common.loading")}</p>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Back Button */}
      <Link
        to="/challenges?mode=written"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
        </svg>
        {t("detail.back")}
      </Link>

      {/* Challenge Title Banner */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {challenge.title}
          </h1>
          <span
            className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getDifficultyBadge(
              challenge.difficulty,
            )}`}
          >
            {challenge.difficulty}
          </span>
          <BookmarkButton kind="challenge" target={challenge.slug} label={challenge.title} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(challenge.skills || []).map((item) => (
            <span
              key={item.id}
              className="text-xs font-medium px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              {item.title}
            </span>
          ))}
        </div>
      </div>

      {/* Condition / Description */}
      <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-xs space-y-2">
        <h2 className="font-bold text-sm text-slate-900 dark:text-slate-100 uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          {t("detail.condition")}
        </h2>
        <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {challenge.description}
        </p>
      </section>

      {/* Evaluation Criteria */}
      <section className="space-y-3">
        <h2 className="font-bold text-base text-slate-900 dark:text-slate-100">{t("detail.criteria")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(challenge.criteria || []).map((criterion) => (
            <div
              key={criterion.id}
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-xs flex flex-col justify-between space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <strong className="text-xs text-slate-900 dark:text-slate-100">{criterion.title}</strong>
                <span className="shrink-0 px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                  {t("detail.criteriaMax")}: {criterion.max_score}
                </span>
              </div>
              {criterion.description && (
                <p className="text-xs text-slate-500 leading-relaxed">{criterion.description}</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Solution Branches & Review */}
      <section className="space-y-4 pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
        <h2 className="font-bold text-xl text-slate-900 dark:text-slate-100">{t("detail.branches")}</h2>

        {authLoading && <p className="text-slate-500 text-sm">{t("common.loading")}</p>}

        {!authLoading && !user && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300">
            <Link to="/login" className="font-bold underline mr-1">
              {t("detail.loginLink")}
            </Link>
            {t("detail.loginPrompt")}
          </div>
        )}

        {user && (
          <form
            onSubmit={handleCreateBranch}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 space-y-3 shadow-xs"
          >
            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">Create New Solution Branch</h3>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("detail.branchTitle")}
              required
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
            />
            <textarea
              value={approach}
              onChange={(e) => setApproach(e.target.value)}
              placeholder={t("detail.branchApproach")}
              rows={2}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-sm shadow-indigo-500/20 transition-all"
            >
              {t("detail.branchCreate")}
            </button>
          </form>
        )}

        <div className="space-y-4">
          {branches.map((branch) => (
            <BranchCard key={branch.id} branch={branch} onReview={handleReview} />
          ))}
          {user && !branches.length && (
            <p className="text-xs text-slate-500 py-4 text-center">{t("detail.branchesEmpty")}</p>
          )}
        </div>
      </section>
    </div>
  );
}
