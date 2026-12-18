import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import Dropdown from "../components/Dropdown";
import PageIntro from "../components/PageIntro";
import { Dictation, Dialogues } from "./SpokenPractice";
import Vocabulary, { SaveVocabulary } from "./Vocabulary";
import { cardFromIssue } from "./vocabularyCard";
import TypingTrainer from "./TypingTrainer";
import { languageExercises, languages } from "./languageBank";
import { languageIssues } from "./languageRules";
import ruLicense from "../../node_modules/dictionary-ru/license?url&no-inline";
import enLicense from "../../node_modules/dictionary-en/license?url&no-inline";
import spellLicense from "../../node_modules/nspell/license?url&no-inline";
import "./languageLab.css";

const sections = [
  ["/language-lab", "Грамматика"], ["/language-check", "Проверка текста"], ["/typing", "Скорость печати"], ["/vocabulary", "Мой словарь"], ["/dictation", "Мини-диктанты"], ["/english-dialogues", "Разговорный английский"],
];
const card = "stats-card rounded-xl p-4";
const button = "gradient-btn rounded-lg px-4 py-2";
const all = "Все темы";

export default function LanguageLab({ section }) {
  const [lang, setLang] = useState("ru");
  const title = sections.find(([path]) => path === "/" + section)[1];
  return <section className="mx-auto max-w-5xl space-y-4">
    <PageIntro title={title} tone="blue" />
    <nav className="language-tabs choice-pills" aria-label="Языки">
      {sections.map(([path, label]) => <NavLink to={path} className="choice-pill" key={path}>{label}</NavLink>)}
    </nav>
    {section !== "english-dialogues" && <Dropdown label="Язык упражнения" options={languages} value={lang} onChange={setLang} />}
    {section === "dictation" ? <Dictation lang={lang} /> : section === "english-dialogues" ? <Dialogues /> :
      section === "vocabulary" ? <Vocabulary lang={lang} /> : section === "language-check" ? <Checker key={lang} lang={lang} /> :
      section === "typing" ? <TypingTrainer key={lang} lang={lang} /> : <Grammar key={lang} lang={lang} />}
  </section>;
}

function shuffle(values) {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index--) {
    const next = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[next]] = [copy[next], copy[index]];
  }
  return copy;
}

function makeRound(bank) {
  return shuffle(bank).slice(0, 5).map((data) => ({ data, options: shuffle(data[2]) }));
}

function Grammar({ lang }) {
  const bank = languageExercises[lang];
  const topics = [all, ...new Set(bank.map(([topic]) => topic))];
  const [topic, setTopic] = useState(all);
  const [round, setRound] = useState(null);
  const [position, setPosition] = useState(0);
  const [order, setOrder] = useState([]);
  const [results, setResults] = useState([]);

  function start(entries) {
    setRound(makeRound(entries));
    setPosition(0); setOrder([]); setResults([]);
  }

  const current = round?.[position];
  const attempt = results[position];
  const total = results.filter((item) => item).length;
  const missed = round?.filter((_, index) => results[index] === false) || [];

  function check(value) {
    setResults((previous) => previous.length === position ? [...previous, value] : previous);
  }

  return <div className={card + " max-w-3xl space-y-4"}>
    <div className="flex flex-wrap gap-2">
      <Dropdown label="Тема" options={topics.map((label) => ({ value: label, label }))} value={topic} onChange={setTopic} />
      <button className={button} type="button" onClick={() => start(bank.filter(([group]) => topic === all || group === topic))}>
        {round ? "Начать заново" : "Начать упражнения"}
      </button>
    </div>
    {current && <div className="space-y-3">
      <p className="text-sm">{current.data[0]} · {position + 1} из {round.length}</p>
      <h2 className="text-xl font-bold">{current.data[1]}</h2>
      {current.data[3] !== null ? <div className="grid gap-2 sm:grid-cols-2">
        {current.options.map((value) => <button type="button" key={value} className="language-answer choice-pill"
          disabled={attempt !== undefined} onClick={() => check(value === current.data[2][current.data[3]])}>{value}</button>)}
      </div> : <>
        <div className="language-word-order" aria-label="Собранное предложение">
          {order.length ? order.map((value, index) => <button className="choice-pill" key={value} type="button"
            disabled={attempt !== undefined} onClick={() => setOrder(order.filter((_, i) => i !== index))}>{value}</button>) : "Нажимай на слова в нужном порядке"}
        </div>
        <div className="choice-pills">{current.options.map((value) => <button className="choice-pill" key={value} type="button"
          disabled={order.includes(value) || attempt !== undefined} onClick={() => setOrder([...order, value])}>{value}</button>)}</div>
        {attempt === undefined && <button type="button" className={button} disabled={order.length !== current.options.length}
          onClick={() => check(order.join(" ") === current.data[2].join(" "))}>Проверить порядок</button>}
      </>}
      {attempt !== undefined && <div role="status" className="space-y-2">
        <p><strong>{attempt ? "Верно." : "Есть ошибка."}</strong> {current.data[4]}</p>
        <p>Ответ · {current.data[3] === null ? current.data[2].join(" ") : current.data[2][current.data[3]]}</p>
        <button className={button} type="button" onClick={() => { setPosition(position + 1); setOrder([]); }}>
          {position + 1 === round.length ? "Посмотреть итог" : "Следующий вопрос"}
        </button>
      </div>}
    </div>}
    {round && !current && <div className="space-y-2" role="status">
      <h2 className="text-xl font-bold">Верных ответов {total} из {round.length}</h2>
      {!!missed.length && <button type="button" className="choice-pill" onClick={() => start(missed.map(({ data }) => data))}>Повторить ошибки</button>}
    </div>}
  </div>;
}

function Checker({ lang }) {
  const [text, setText] = useState("");
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dictionaryFailed, setDictionaryFailed] = useState(false);
  const worker = useRef(null);
  const revision = useRef(0);
  useEffect(() => () => worker.current?.terminate(), []);

  function change(value) {
    revision.current++;
    setText(value); setResults(null); setBusy(false); setDictionaryFailed(false);
  }

  function check(value) {
    const id = ++revision.current;
    const rules = languageIssues(value, lang);
    setBusy(true); setDictionaryFailed(false);
    function finish(items, failed = false) {
      if (id !== revision.current) return;
      setResults([...rules, ...items].sort((left, right) => left.start - right.start || left.end - right.end));
      setBusy(false); setDictionaryFailed(failed);
    }
    try {
      worker.current ??= new Worker(new URL("./spellcheck.worker.js", import.meta.url), { type: "module" });
      worker.current.onmessage = ({ data }) => {
        if (data.id === id) finish(data.items || [], Boolean(data.failed));
      };
      worker.current.onerror = () => {
        worker.current?.terminate();
        worker.current = null;
        finish([], true);
      };
      worker.current.postMessage({ id, lang, text: value, rules });
    } catch { finish([], true); }
  }

  function apply(issues) {
    const next = [...issues].reverse().reduce((value, issue) => value.slice(0, issue.start) + issue.after + value.slice(issue.end), text);
    setText(next); setResults(null); check(next);
  }

  const automatic = results?.filter((issue) => issue.category !== "spelling") || [];

  return <div className={card + " max-w-4xl space-y-4"}>
    <p className="text-sm">Проверка использует словарь и правила грамматики. Текст обрабатывается в браузере.</p>
    <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); check(text); }}>
      <label className="grid gap-2">Текст для проверки
        <textarea className="rounded-lg border border-slate-400 p-3" rows={8} maxLength={12000}
          required value={text} onChange={(event) => change(event.target.value)} />
      </label>
      <button className={button + " w-fit"} disabled={busy || !text.trim()} type="submit">{busy ? "Проверяю…" : "Проверить текст"}</button>
    </form>
    {dictionaryFailed && <p role="alert">Словарь не загрузился. Показана проверка по правилам.</p>}
    {!busy && results?.length === 0 && <p role="status">{dictionaryFailed ? "По правилам замечаний нет." : "Словарь и правила не нашли замечаний."}</p>}
    {!busy && !!results?.length && <div className="space-y-2">
      <p role="status">Подсказок {results.length}</p>
      {automatic.length > 0 && <button type="button" className="choice-pill" onClick={() => apply(automatic)}>
        {automatic.length === results.length ? "Внести все исправления" : "Внести исправления по правилам"}
      </button>}
      <ol className="space-y-2">
        {results.map((issue) => <li className="language-issue" key={issue.category + ":" + issue.start + ":" + issue.end}>
          {issue.category === "spelling" ? <>
            <p className="break-words"><strong>{issue.before}</strong></p>
            <p className="text-sm">{issue.reason}</p>
            <div className="flex flex-wrap gap-2">{issue.suggestions.map((value) => <span key={value} className="inline-flex flex-wrap items-center gap-1">
              <button type="button" className="choice-pill" onClick={() => apply([{ ...issue, after: value }])}>{value}</button>
              <SaveVocabulary payload={cardFromIssue(text, lang, issue, value)} />
            </span>)}</div>
          </> : <>
            <p className="break-words"><del>{issue.before ? issue.before.trim() || "лишний пробел" : "пропущенный знак"}</del>
              {" → "}<strong>{issue.after === " " ? "один пробел" : issue.after.trim() || "удалить"}</strong></p>
            <p className="text-sm">{issue.reason}</p>
            <div className="choice-pills">
              <button type="button" className="choice-pill" onClick={() => apply([issue])}>Исправить</button>
              <SaveVocabulary payload={cardFromIssue(text, lang, issue, issue.after)} />
            </div>
          </>}
        </li>)}
      </ol>
    </div>}
    <details className="text-sm">
      <summary className="cursor-pointer">Словари и лицензии</summary>
      <div className="mt-2 flex flex-wrap gap-3">
        <a href={ruLicense} className="underline">Русский словарь</a><a href={enLicense} className="underline">Английский словарь</a>
        <a href={spellLicense} className="underline">Движок nspell</a>
      </div>
    </details>
  </div>;
}

