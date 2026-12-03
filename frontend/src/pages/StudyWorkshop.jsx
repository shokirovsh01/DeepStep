import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import FormulaTrainer from "./FormulaTrainer";
import Dropdown from "../components/Dropdown";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { conversions, convertUnit, formulaBank } from "./formulaBank";
import { correctAnswer, formatNumber, levels, makeWorksheet, numberInput, subjects } from "./workshopMath";
import { useWorksheetSync } from "./useWorksheetSync";
import "./studyWorkshop.css";

const sections = [
  ["/workshop", "Генератор задач"], ["/formulas", "Справочник формул"], ["/units", "Единицы измерения"], ["/formula-trainer", "Тренажёр формул"],
];
const subjectChoices = Object.entries(subjects).map(([value, label]) => ({ value, label }));
const difficultyChoices = levels.map(([value, label]) => ({ value, label }));
const panel = "stats-card rounded-xl p-4";
const field = "rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700";
const primary = "gradient-btn rounded-lg px-4 py-2";

export default function StudyWorkshop({ section }) {
  const { user } = useAuth();
  const selected = sections.find(([path]) => path === "/" + section);
  const descriptions = {
    workshop: "Собери лист из пяти задач, проверь ответы и посмотри решения. Можно распечатать задания.",
    formulas: "Условия применения, примеры и расчёты по формулам алгебры, физики и химии.",
    "formula-trainer": "Узнай формулу по названию, разбери пример и повтори ошибки.",
    units: "Переводи длину, площадь, объём, массу, скорость, время и температуру.",
  };
  return <div className="mx-auto max-w-5xl space-y-5">
    <div className="worksheet-screen space-y-4">
      <PageIntro title={selected[1]} description={descriptions[section]} tone="blue" />
      <nav className="choice-pills" aria-label="Учебная мастерская">
        {sections.map(([path, label]) => <Link className="choice-pill" key={path} to={path}
          aria-current={path === "/" + section ? "page" : undefined}>{label}</Link>)}
      </nav>
    </div>
    {section === "workshop" ? <Worksheet key={user?.username || "guest"} username={user?.username} /> :
      section === "formulas" ? <Formulas /> : section === "units" ? <Converter /> : <FormulaTrainer />}
  </div>;
}

function validRound(round) {
  return round && Object.hasOwn(subjects, round.subject) && levels.some(([id]) => id === round.level)
    && Number.isInteger(round.seed) && Array.isArray(round.answers) && round.answers.length === 5
    && round.answers.every((value) => typeof value === "string");
}

function Worksheet({ username }) {
  const [params, setParams] = useSearchParams();
  const { data: store, status: syncStatus, setData: setStore, resolve, retry } = useWorksheetSync(username, (cached) => {
    const saved = {
      round: validRound(cached?.round) ? cached.round : null,
      history: Array.isArray(cached?.history) ? cached.history.slice(0, 12) : [],
    };
    const subject = params.get("subject"), level = params.get("level"), variant = params.get("variant");
    if (!Object.hasOwn(subjects, subject) || !levels.some(([id]) => id === level) ||
        !/^\d{1,3}$/.test(variant || "") || Number(variant) >= 997) return saved;
    const seed = Number(variant);
    if (saved.round?.subject === subject && saved.round?.level === level && saved.round?.seed === seed) return saved;
    return { ...saved, round: { subject, level, seed, answers: Array(5).fill("") } };
  });
  const round = validRound(store.round) ? store.round : null;
  const [chosenSubject, setSubject] = useState(null);
  const [chosenLevel, setLevel] = useState(null);
  const subject = chosenSubject || round?.subject ||
    (Object.hasOwn(subjects, params.get("subject")) ? params.get("subject") : "algebra");
  const level = chosenLevel || round?.level || "start";
  const [hint, setHint] = useState({});
  const [error, setError] = useState("");
  const [share, setShare] = useState("");
  const list = round ? makeWorksheet(round.subject, round.level, round.seed) : [];
  const result = round?.score;
  const submitted = typeof result === "number";

  function generate() {
    let seed = Math.floor(Math.random() * 997);
    if (seed === round?.seed) seed = (seed + 1) % 997;
    setStore((previous) => ({ ...previous, round: { subject, level, seed, answers: Array(5).fill("") } }));
    if (params.has("variant")) setParams({}, { replace: true });
    setShare("");
    setHint({});
    setError("");
  }

  function change(index, value) {
    setStore((previous) => {
      const answers = [...previous.round.answers];
      answers[index] = value;
      return { ...previous, round: { ...previous.round, answers } };
    });
    setError("");
  }

  function check(event) {
    event.preventDefault();
    const invalid = round.answers.findIndex((value) => numberInput(value) === null);
    if (invalid >= 0) {
      setError(`В задаче ${invalid + 1} введи число или дробь через косую черту, например 3/4.`);
      document.getElementById("worksheet-answer-" + invalid)?.focus();
      return;
    }
    const score = list.filter((item, index) => correctAnswer(round.answers[index], item.answer)).length;
    setStore((previous) => ({ round: { ...previous.round, score },
      history: [{ subject: round.subject, level: round.level, score, date: new Date().toISOString() }, ...previous.history].slice(0, 12) }));
  }

  const levelLabels = Object.fromEntries(levels);
  return <>
    <div className="worksheet-screen space-y-4">
      {username && <div className={panel + " flex flex-wrap items-center gap-2 text-sm"}>
        <span role="status">{{
          loading: "Проверяем сохранённый вариант…",
          pending: "Сохраняем в аккаунте…",
          saved: "Вариант и история синхронизированы",
          offline: "Синхронизация недоступна. Изменения сохранены на этом устройстве.",
          conflict: "Есть другая версия варианта в аккаунте. Выбери, какую продолжить.",
        }[syncStatus]}</span>
        {syncStatus === "offline" && <button type="button" className="choice-pill" onClick={retry}>Повторить</button>}
        {syncStatus === "conflict" && <>
          <button type="button" className="choice-pill" onClick={() => { setParams({}, { replace: true }); setHint({}); setError(""); resolve(true); }}>Загрузить из аккаунта</button>
          <button type="button" className="choice-pill" onClick={() => resolve(false)}>Продолжить на этом устройстве</button>
        </>}
      </div>}
      <div className={panel + " flex flex-wrap items-end gap-3"}>
        <div className="grid gap-1"><span className="text-sm font-semibold">Предмет</span>
          <Dropdown label="Предмет" options={subjectChoices} value={subject} onChange={setSubject} />
        </div>
        <div className="grid gap-1"><span className="text-sm font-semibold">Уровень</span>
          <Dropdown label="Уровень" options={difficultyChoices} value={level} onChange={setLevel} />
        </div>
        <button type="button" className={primary} onClick={generate}>{round ? "Новый вариант" : "Создать вариант"}</button>
        {round && <>
          <button type="button" className="choice-pill" onClick={() => window.print()}>Распечатать задания</button>
          <button type="button" className="choice-pill" onClick={async () => {
            const query = new URLSearchParams({ subject: round.subject, level: round.level, variant: String(round.seed) });
            const url = new URL("workshop?" + query, window.location.origin).href;
            try { await navigator.clipboard.writeText(url); setShare("Ссылка скопирована."); }
            catch { setShare(url); }
          }}>Скопировать ссылку на вариант</button>
        </>}
      </div>
      {share && <p className="break-all text-sm" role="status">{share}</p>}
      {round && <form className="space-y-3" onSubmit={check}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{subjects[round.subject]} · {levelLabels[round.level]}</h2>
          {submitted && <p role="status" className="font-bold">Верных ответов {result} из {list.length}</p>}
        </div>
        {list.map((item, index) => <fieldset key={item.prompt} className={panel + " workshop-task space-y-2"}>
          <legend className="px-2 text-sm font-bold">{index + 1}. {item.topic}</legend>
          <p>{item.prompt}</p>
          <label className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Ответ{item.unit ? ", " + item.unit : ""}</span>
            <input id={"worksheet-answer-" + index} className={field + " w-36"} value={round.answers[index]}
              inputMode="text" maxLength={40} disabled={submitted} required onChange={(event) => change(index, event.target.value)} />
          </label>
          {!submitted && <button type="button" className="choice-pill" onClick={() => setHint({ ...hint, [index]: (hint[index] || 0) + 1 })}
            disabled={(hint[index] || 0) >= item.hints.length}>Подсказка</button>}
          {!submitted && hint[index] > 0 && <ul className="list-disc space-y-1 pl-5">{item.hints.slice(0, hint[index]).map((line) => <li key={line}>{line}</li>)}</ul>}
          {submitted && <details open={!correctAnswer(round.answers[index], item.answer)}>
            <summary className="cursor-pointer font-bold">{correctAnswer(round.answers[index], item.answer) ? "Верно. Посмотреть разбор" : "Есть ошибка. Посмотреть разбор"}</summary>
            <p className="mt-2">Ответ {item.correctText || formatNumber(item.answer)} {item.unit || ""}</p>
            <ol className="list-decimal space-y-1 pl-5">{item.ways.map((line) => <li key={line}>{line}</li>)}</ol>
          </details>}
        </fieldset>)}
        {error && <p role="alert" className="workshop-error">{error}</p>}
        {!submitted && <button className={primary} type="submit">Проверить весь вариант</button>}
      </form>}
      {store.history.length > 0 && <section className={panel + " space-y-2"}>
        <h2 className="font-bold">{username ? "Последние решения" : "Последние решения на этом устройстве"}</h2>
        <ul className="space-y-1">{store.history.map((row, index) => <li key={row.date + index}>
          {subjects[row.subject]} · {levelLabels[row.level]} · {row.score} из 5
        </li>)}</ul>
      </section>}
    </div>
    {round && <section className="worksheet-paper">
      <h1>DeepStep · {subjects[round.subject]} · {levelLabels[round.level]} · Вариант {round.seed + 1}</h1>
      <p>Имя ___________________________________  Дата ________________</p>
      <ol>{list.map((item) => <li key={item.prompt}><p>{item.prompt}</p><p>Ответ {item.unit ? "(" + item.unit + ") " : ""}__________________________________________</p></li>)}</ol>
    </section>}
  </>;
}

function Formulas() {
  const [subject, setSubject] = useState("");
  const [query, setQuery] = useState("");
  const search = query.toLocaleLowerCase("ru").trim();
  const visible = formulaBank.filter((item) => (!subject || item.subject === subject) &&
    (item.title + " " + item.formula + " " + item.condition).toLocaleLowerCase("ru").includes(search));
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <Dropdown label="Предмет" options={[{ value: "", label: "Все предметы" }, ...subjectChoices]} value={subject} onChange={setSubject} />
      <input className={field + " min-w-0 flex-1"} value={query} aria-label="Поиск формулы" placeholder="Например, закон Ома"
        maxLength={60} onChange={(e) => setQuery(e.target.value)} />
    </div>
    {visible.length === 0 && <p role="status">Формулы не найдены.</p>}
    <div className="grid gap-3 md:grid-cols-2">{visible.map((item) => <Formula key={item.id} item={item} />)}</div>
    <p className="flex flex-wrap gap-3 text-sm">
      <a className="underline" href="https://openstax.org/books/college-physics-2e/pages/20-2-ohms-law-resistance-and-simple-circuits" target="_blank" rel="noreferrer">Закон Ома · OpenStax</a>
      <a className="underline" href="https://openstax.org/books/chemistry-2e/pages/3-4-other-units-for-solution-concentrations" target="_blank" rel="noreferrer">Массовая доля · OpenStax</a>
    </p>
  </div>;
}

function Formula({ item }) {
  const [values, setValues] = useState(() => item.fields.map(() => ""));
  const [result, setResult] = useState(undefined);

  function calculate(values) {
    const numbers = values.map(numberInput);
    const answer = numbers.includes(null) ? null : item.calculate(numbers);
    setResult(Number.isFinite(answer) ? answer : null);
  }

  return <article className={panel + " min-w-0 space-y-2"}>
    <h2 className="text-lg font-bold">{item.title}</h2>
    <p className="workshop-formula">{item.formula}</p>
    <p className="text-sm">{item.condition}</p>
    <details>
      <summary className="cursor-pointer font-semibold">Рассчитать по формуле</summary>
      <form className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); calculate(values); }}>
        <div className="grid gap-2 sm:grid-cols-2">
          {item.fields.map((label, index) => <label key={label} className="grid gap-1 text-sm">{label}
            <input className={field + " w-full"} inputMode="text" required maxLength={40} value={values[index]} onChange={(event) => {
              const next = [...values];
              next[index] = event.target.value;
              setValues(next);
              setResult(undefined);
            }} />
          </label>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primary}>Рассчитать</button>
          <button type="button" className="choice-pill" onClick={() => {
            const example = item.example.map(String);
            setValues(example);
            calculate(example);
          }}>Подставить пример</button>
        </div>
        {result === null && <p role="alert" className="workshop-error">Проверь числа и условия применения формулы.</p>}
        {typeof result === "number" && <p role="status" className="font-bold">Результат {formatNumber(result)} {item.unit || ""}</p>}
      </form>
    </details>
    <Link className="inline-block text-sm underline" to={"/workshop?subject=" + item.subject}>Задачи по предмету</Link>
  </article>;
}

function Converter() {
  const [kind, setKind] = useState("speed");
  const [from, setFrom] = useState("км/ч");
  const [to, setTo] = useState("м/с");
  const [raw, setRaw] = useState("");
  const options = Object.keys(conversions[kind].units).map((value) => ({ label: value, value }));
  const result = convertUnit(numberInput(raw), kind, from, to);
  return <div className={panel + " max-w-3xl space-y-3"}>
    <Dropdown label="Величина" value={kind} options={Object.entries(conversions).map(([value, item]) => ({ label: item.title, value }))}
      onChange={(next) => {
        const [first, second] = Object.keys(conversions[next].units);
        setKind(next); setFrom(first); setTo(second);
      }} />
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm font-semibold">Значение
        <input className={field + " w-36"} value={raw} inputMode="text" maxLength={40} onChange={(event) => setRaw(event.target.value)} />
      </label>
      <div className="grid gap-1"><span className="text-sm">Из</span><Dropdown label="Из единицы" value={from} options={options} onChange={setFrom} /></div>
      <div className="grid gap-1"><span className="text-sm">В</span><Dropdown label="В единицу" value={to} options={options} onChange={setTo} /></div>
      <button type="button" className="choice-pill" onClick={() => { setFrom(to); setTo(from); }}>Поменять местами</button>
    </div>
    {result === null ? (raw.trim() && <p role="alert" className="workshop-error">Проверь число и допустимый диапазон.</p>) :
      <p role="status" className="workshop-formula">{formatNumber(result)} {to}</p>}
    <a className="inline-block text-sm underline" href="https://www.nist.gov/pml/owm/si-units-temperature" target="_blank" rel="noreferrer">Шкалы температур · NIST</a>
  </div>;
}
