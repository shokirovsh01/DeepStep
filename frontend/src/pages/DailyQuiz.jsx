import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import Dropdown from "../components/Dropdown";
import SaveMistakes from "../components/SaveMistakes";
import ShortQuiz from "../components/ShortQuiz";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const url = "/challenges/quiz/daily/";

function readDraft(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function draftAnswers(draft, round) {
  if (!draft || !round?.questions || draft.day !== round.day || draft.slug !== round.category.slug ||
      draft.questions !== round.questions.map((item) => item.id).join(",")) return {};
  return Object.fromEntries(Object.entries(draft.answers || {}).filter(([index, answer]) =>
    /^[0-2]$/.test(index) && Number.isInteger(answer) && answer >= 0 && answer <= 3));
}

function remember(key, round, answers = {}) {
  if (!round?.questions || round.result) return;
  try {
    localStorage.setItem(key, JSON.stringify({
      day: round.day, slug: round.category.slug, questions: round.questions.map((item) => item.id).join(","), answers,
    }));
  } catch { /* The current round remains usable with storage disabled. */ }
}

function clearDraft(key) {
  try { localStorage.removeItem(key); } catch { /* Storage is optional. */ }
}

export default function DailyQuiz() {
  const { user, loading, setUser } = useAuth();
  const { t } = useI18n();
  const username = user?.username;
  const draftKey = "deepstep-daily:" + username;
  const [loaded, setLoaded] = useState(null);
  const [categories, setCategories] = useState([]);
  const [round, setRound] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [practice, setPractice] = useState(false);
  const [version, setVersion] = useState(0);
  const [initialAnswers, setInitialAnswers] = useState({});
  const [resumed, setResumed] = useState(false);

  useEffect(() => {
    if (!username) return;
    let active = true;
    Promise.all([api(url), api("/challenges/quiz/categories/", { auth: false })])
      .then(async ([data, topics]) => {
        const available = topics.filter((item) => item.question_count >= 3);
        const draft = readDraft(draftKey);
        const saved = !data.result && draft?.day === data.day && available.some((item) => item.slug === draft.slug)
          ? await api(url + "?category=" + encodeURIComponent(draft.slug)).catch(() => null) : null;
        if (!active) return;
        const restored = saved || data;
        const answers = restored.result ? {} : draftAnswers(draft, restored);
        setCategories(available);
        setRound(restored);
        setInitialAnswers(answers);
        setResumed(Object.keys(answers).length > 0);
        if (restored.result) clearDraft(draftKey);
        setLoaded({ username, failed: false });
      })
      .catch(() => { if (active) setLoaded({ username, failed: true }); });
    return () => { active = false; };
  }, [username, draftKey]);

  async function select(slug) {
    setBusy(true);
    setError(false);
    try {
      const data = await api(url + "?category=" + encodeURIComponent(slug));
      const previous = data.result ? {} : draftAnswers(readDraft(draftKey), data);
      setRound(data);
      setInitialAnswers(previous);
      setResumed(Object.keys(previous).length > 0);
      if (data.result) clearDraft(draftKey);
      else remember(draftKey, data, previous);
      setPractice(false);
      setVersion((value) => value + 1);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function submit(answers) {
    setBusy(true);
    setError(false);
    try {
      const data = await api(url, { method: "POST", body: { token: round.token, answers, practice } });
      setRound(data);
      if (!practice) {
        clearDraft(draftKey);
        setResumed(false);
        api("/users/me/").then((profile) => setUser((current) => current?.username === username ? profile : current)).catch(() => {});
      }
    } catch (failure) {
      if (failure.status === 409) {
        const fresh = await api(url).catch(() => null);
        if (fresh) {
          setRound(fresh);
          setInitialAnswers({});
          setResumed(false);
          clearDraft(draftKey);
          setPractice(false);
          setVersion((value) => value + 1);
        }
      }
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function replay() {
    setRound({ ...round, result: null });
    setPractice(true);
    setInitialAnswers({});
    setResumed(false);
    setError(false);
    setVersion((value) => value + 1);
  }

  return (
    <section className="space-y-5">
      <PageIntro title={t("daily.title")} description={t("daily.intro")} />
      {loading || (user && loaded?.username !== username) ? <p role="status">{t("common.loading")}</p> :
        !user ? <Link className="choice-pill" to="/login" state={{ next: "/daily" }}>{t("nav.login")}</Link> :
        loaded.failed ? <p role="alert">{t("daily.error")}</p> : (
          <>
            {!round?.result && !practice && (
              <fieldset className="w-full max-w-sm space-y-1" disabled={busy}>
                <legend className="text-sm font-semibold">{t("quiz.category")}</legend>
                <Dropdown label={t("quiz.category")} value={round?.category?.slug || ""}
                  options={categories.map((item) => ({ value: item.slug, label: item.name }))} onChange={select} />
              </fieldset>
            )}
            {error && <p role="alert">{t("daily.error")}</p>}
            {round?.questions && (
              <>
                <h2 className="text-lg font-bold">{round.category.name}</h2>
                {practice && <p className="text-sm">{t("daily.practice")}</p>}
                {resumed && !round.result && <p className="text-sm" role="status">{t("daily.resumed")}</p>}
                <ShortQuiz key={version} questions={round.questions} result={round.result} busy={busy}
                  initialAnswers={initialAnswers} onSubmit={submit}
                  questionSource={(question) => ({ question_id: question.id })}
                  onAnswersChange={practice ? undefined : (answers) => remember(draftKey, round, answers)} />
                {round.result?.score < round.result?.total && <SaveMistakes key={round.result.attempt_id} attemptId={round.result.attempt_id} />}
                {round.result && <button className="choice-pill" type="button" onClick={replay}>{t("daily.replay")}</button>}
              </>
            )}
          </>
        )}
    </section>
  );
}
