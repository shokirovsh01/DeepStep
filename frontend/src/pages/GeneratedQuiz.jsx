import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import { PracticeHistory } from "./PracticeMenu";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

export default function GeneratedQuiz() {
  const { t, lang } = useI18n();
  const { user, loading } = useAuth();
  const [topic, setTopic] = useState("");
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate(event) {
    event.preventDefault();
    if (topic.trim().length < 3 || busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await api("/challenges/quiz/generate/", { method: "POST", body: { topic: topic.trim(), locale: lang, save: true } });
      navigate("/practice/" + data.id);
    } catch (failure) {
      setError(failure.status === 429 ? "generate.limit" : "generate.error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5">
      <PageIntro title={t("generate.title")} description={t("generate.intro")} tone="blue" />
      {loading ? <p role="status">{t("common.loading")}</p> :
        !user ? <Link to="/login" state={{ next: "/ai-quiz" }} className="choice-pill">{t("nav.login")}</Link> : (
          <>
            <form onSubmit={generate} className="max-w-3xl space-y-2">
              <label htmlFor="quiz-topic" className="block font-semibold">{t("generate.topic")}</label>
              <div className="flex flex-wrap gap-2">
                <input id="quiz-topic" required minLength={3} maxLength={300}
                  placeholder={t("generate.placeholder")} value={topic} onChange={(event) => setTopic(event.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-700" />
                <button type="submit" disabled={busy || topic.trim().length < 3}
                  className="gradient-btn rounded-xl px-4 py-2 disabled:opacity-50">{t("generate.action")}</button>
              </div>
            </form>
            {busy && <p role="status">{t("generate.checking")}</p>}
            {error && <p role="alert">{t(error)}</p>}
            <PracticeHistory key={user.username} kind="ai" />
          </>
        )}
    </section>
  );
}
