import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import ExplainAnswer from "../components/ExplainAnswer";
import SaveMistakes from "../components/SaveMistakes";
import ShortQuiz from "../components/ShortQuiz";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

export default function PracticeSession() {
  const { practiceId } = useParams();
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Link to="/login" state={{ next: "/practice/" + practiceId }} className="choice-pill">{t("nav.login")}</Link>;
  return <Session key={user.username + practiceId} id={practiceId} />;
}

function Session({ id }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const [retryResult, setRetryResult] = useState(null);
  const [clock, setClock] = useState(null);
  const revision = useRef(0);
  const endpoint = "/practice/" + id + "/";

  useEffect(() => {
    let active = true;
    api(endpoint).then((loaded) => {
      if (!active) return;
      revision.current = loaded.revision;
      setData(loaded);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [endpoint]);

  useEffect(() => {
    if (!data?.deadline || data.result) return;
    let active = true;
    let requesting = false;
    const deadline = Date.parse(data.deadline);
    const offset = (Date.parse(data.server_time) || Date.now()) - Date.now();
    function tick() {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now() - offset) / 1000));
      setClock(remaining);
      if (remaining || requesting || !active) return;
      requesting = true;
      api(endpoint).then((loaded) => {
        if (active && loaded.result) setData(loaded);
      }).catch(() => { if (active) setError(true); }).finally(() => { requesting = false; });
    }
    tick();
    const interval = setInterval(tick, 1000);
    return () => { active = false; clearInterval(interval); };
  }, [data, endpoint]);

  function save(answers) {
    if ((!data?.deadline && data?.kind !== "sprint" && !data?.assessment) || clock === 0) return;
    const values = data.questions.map((_, index) => answers[index] ?? null);
    api(endpoint, { method: "PATCH", body: { answers: values, revision: ++revision.current } })
      .catch(() => setError(true));
  }

  async function submit(answers) {
    setBusy(true);
    setError(false);
    try {
      const loaded = await api(endpoint, { method: "POST", body: { answers, retry, revision: ++revision.current } });
      if (retry) setRetryResult(loaded.result);
      else setData(loaded);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <p role={error ? "alert" : "status"}>{t(error ? "practice.error" : "common.loading")}</p>;
  const exam = data.kind === "exam";
  const sprint = data.kind === "sprint";
  const title = sprint ? t("journal.sprint") : exam ? t("exam.title") + " · " + t("exam." + data.title) : data.title;
  const back = data.assessment ? "/assessment/" + data.assessment : sprint ? "/study-journal" : data.kind === "ai" ? "/ai-quiz" : exam ? "/exam" : "/shared-quizzes";
  const missed = data.result?.feedback.flatMap((item, index) => item.is_correct ? [] : [index]) || [];
  const indexes = retry ? missed : data.questions.map((_, index) => index);
  const result = retry ? retryResult : data.result;
  const initial = Object.fromEntries((data.draft || []).flatMap((answer, index) => answer === null ? [] : [[index, answer]]));

  return (
    <section className="space-y-5">
      <Link to={back} className="choice-pill inline-flex">← {t("practice.back")}</Link>
      <PageIntro title={title} tone="blue" />
      {data.owner && data.kind === "shared" && (
        <div className="stats-card max-w-3xl space-y-3 rounded-xl p-4">
          <SharePractice id={id} />
          <h2 className="font-bold">{t("shared.results")}</h2>
          {data.participants.length ? (
            <ul className="space-y-1 text-sm">
              {data.participants.map((row) => <li key={row.username}>{row.username} · {row.score} / {data.questions.length}</li>)}
            </ul>
          ) : <p>{t("shared.noResults")}</p>}
        </div>
      )}
      {exam && !result && clock !== null && (
        <p role="timer" className="stats-card sticky top-20 z-10 w-fit rounded-xl px-3 py-2 font-bold tabular-nums">
          {t("exam.time")} {Math.floor(clock / 60)}:{String(clock % 60).padStart(2, "0")}
        </p>
      )}
      {error && <p role="alert">{t("practice.error")}</p>}
      {exam && result && (
        <section className="stats-card max-w-3xl space-y-2 rounded-xl p-4">
          <p role="status" className="text-lg font-bold">{t("quiz.score")} {result.score} / {data.questions.length}</p>
          <h2 className="font-bold">{t("exam.topics")}</h2>
          <ul className="space-y-2">
            {result.topics.map((topic) => (
              <li key={topic.name} className="grid gap-1">
                <span>{topic.name} · {topic.score} / {topic.total}</span>
                <progress className="stats-progress h-2 w-full" value={topic.score} max={topic.total} aria-label={topic.name} />
              </li>
            ))}
          </ul>
          {result.topics[0]?.score < result.topics[0]?.total && (
            <p className="text-sm">{t("exam.reviewFirst")} <strong>{result.topics[0].name}</strong></p>
          )}
        </section>
      )}
      {data.result && missed.length > 0 && <SaveMistakes practiceId={id} />}
      {data.result && missed.length > 0 && <Link to="/review-cards" className="choice-pill inline-flex">{t("nav.review-cards")}</Link>}
      {data.kind === "ai" && data.result && missed.length > 0 && (
        <button type="button" className="choice-pill" onClick={() => { setRetry(!retry); setRetryResult(null); }}>
          {t(retry ? "practice.first" : "practice.retry")}
        </button>
      )}
      <ShortQuiz key={retry ? "retry" : "regular"} initialAnswers={retry ? {} : initial}
        questions={indexes.map((index) => data.questions[index])} result={result} onSubmit={submit}
        busy={busy || (exam && clock === 0)} allowPartial={exam} showSummary={!exam} onAnswersChange={exam || sprint || data.assessment ? save : undefined}
        questionSource={(_, index) => ({ practice_id: id, position: indexes[index] })}
        answerExtra={!retry ? (_, index) => <ExplainAnswer id={id} position={index} complete={Boolean(result)} /> : undefined} />
    </section>
  );
}

export function SharePractice({ id }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const link = window.location.origin + "/practice/" + id;
  return (
    <div className="flex flex-wrap gap-2">
      <input readOnly value={link} aria-label={t("shared.link")} onFocus={(event) => event.target.select()}
        className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-sm dark:border-slate-700" />
      <button type="button" className="choice-pill" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); }
      }}>{t(copied ? "duel.copied" : "shared.copy")}</button>
    </div>
  );
}
