import { useI18n } from "../context/useI18n";

const style = "min-w-0 rounded-lg border border-slate-300 p-2 dark:border-slate-700";

export function QuestionEditor({ item, change, bank = false }) {
  const { t } = useI18n();
  return (
    <fieldset className="grid gap-2 rounded-xl border border-slate-300 p-3 dark:border-slate-700">
      <label className="grid gap-1">
        {t("quiz.question")}
        <textarea required maxLength={bank ? 950 : 300} value={item.prompt} className={style} rows={2}
          onChange={(event) => change({ ...item, prompt: event.target.value })} />
      </label>
      <div aria-label={t("shared.correct")} role="group" className="grid gap-2">
        <p className="text-sm">{t("shared.correct")}</p>
        {item.options.map((option, index) => (
          <div key={index} className="flex flex-wrap gap-2">
            <button type="button" className="choice-pill" aria-pressed={item.correct_index === index}
              onClick={() => change({ ...item, correct_index: index })}>{String.fromCharCode(65 + index)}</button>
            <input required aria-label={t("shared.option") + " " + (index + 1)} maxLength={200}
              value={option} className={style + " flex-1"}
              onChange={(event) => change({ ...item, options: item.options.map((old, key) => key === index ? event.target.value : old) })} />
          </div>
        ))}
      </div>
      <label className="grid gap-1">
        {t("shared.explanation")}
        <textarea required maxLength={bank ? 10000 : 950} className={style} rows={2} value={item.explanation}
          onChange={(event) => change({ ...item, explanation: event.target.value })} />
      </label>
    </fieldset>
  );
}
