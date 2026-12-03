import { useState } from "react";
import ReportQuestion from "./ReportQuestion";
import { useI18n } from "../context/useI18n";

export default function ShortQuiz({ questions, result, onSubmit, busy, initialAnswers = {}, onAnswersChange, allowPartial = false, showSummary = true, questionSource, answerExtra }) {
  const { t } = useI18n();
  const [answers, setAnswers] = useState(initialAnswers);
  const canSubmit = allowPartial ? Object.keys(answers).length > 0 : Object.keys(answers).length === questions.length;
  return (
    <form className="max-w-3xl space-y-4" onSubmit={(event) => {
      event.preventDefault();
      if (!result && !busy && canSubmit) {
        onSubmit(questions.map((_, index) => answers[index] ?? null));
      }
    }}>
      {questions.map((question, index) => {
        const feedback = result?.feedback[index];
        const picked = result ? result.answers[index] : answers[index];
        return (
          <div key={index}>
          <fieldset disabled={busy || Boolean(result)}
            className="min-w-0 space-y-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <legend className="px-2 text-sm font-semibold">{t("quiz.question")} {index + 1}</legend>
            <p className="mb-3 whitespace-pre-line break-words font-semibold">{question.prompt}</p>
            {question.verified && <p className="text-xs text-emerald-700 dark:text-emerald-300">Проверено преподавателем</p>}
            {question.options.map((option, choice) => (
              <label key={choice} className={"flex gap-3 rounded-lg border px-3 py-2 text-sm " + (
                feedback?.correct_index === choice ? "border-emerald-500 bg-emerald-500/10" :
                picked === choice ? "border-indigo-500 bg-indigo-500/10" : "border-slate-200 dark:border-slate-700"
              )}>
                <input type="radio" name={"short-question-" + index} checked={picked === choice}
                  onChange={() => {
                    const next = { ...answers, [index]: choice };
                    setAnswers(next);
                    onAnswersChange?.(next);
                  }} />
                <span>{option}{feedback?.correct_index === choice && <strong className="ml-2">{t("quiz.correct")}</strong>}</span>
              </label>
            ))}
            {feedback && <p className="break-words pt-2 text-sm">{feedback.explanation}</p>}
            {feedback?.source_quote && <blockquote className="border-l-2 border-indigo-400 pl-2 text-sm">«{feedback.source_quote}»</blockquote>}
          </fieldset>
          {questionSource && <ReportQuestion source={questionSource(question, index)} />}
          {answerExtra?.(question, index)}
          </div>
        );
      })}
      {result ? showSummary && (
        <p role="status" className="font-bold">
          {t("quiz.score")} {result.score} / {questions.length}
          {result.xp_earned > 0 && ` · +${result.xp_earned} XP`}
        </p>
      ) : (
        <button type="submit" disabled={busy || !canSubmit}
          className="gradient-btn rounded-xl px-4 py-2 disabled:opacity-50">
          {t(busy ? "quiz.checking" : "quiz.check")}
        </button>
      )}
    </form>
  );
}
