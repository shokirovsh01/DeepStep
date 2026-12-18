import {Link} from "react-router-dom";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { typingText } from "./languageBank";
import {
  combineKeys, defaultTypingOptions, durations, editTyping, nextPassage, makeTypingWords, normalizeTypingText,
  typingModes, typingScore, weakKeys, wordCounts,
} from "./typingPractice";
import "./typingTrainer.css";

const initialRound = {
  entries: [""], typed: 0, missed: 0, keyStats: {}, errorWords: [], lastWrong: false, start: null, now: 0, end: null, complete: false, samples: [],
};

function read(key, defaultValue) {
  try { return JSON.parse(localStorage.getItem(key)) ?? defaultValue; } catch { return defaultValue; }
}

function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Keep data for the current session. */ }
}

function modeName(mode) {
  return typingModes.find(([value]) => value === mode)?.[1] || "";
}

function resultKey(options) {
  const rules = [options.mode, options.strict];
  if (options.mode === "custom") return JSON.stringify([...rules, options.text]);
  if (options.mode === "passage") return JSON.stringify(rules);
  if (options.mode === "practice") return JSON.stringify([...rules, options.count]);
  return JSON.stringify([...rules, options.mode === "time" ? options.duration : options.count,
    options.punctuation, options.numbers]);
}

export default function TypingTrainer({ lang }) {
  const settingsKey = "deepstep-typing-options:" + lang;
  const historyKey = "deepstep-typing-history:" + lang;
  const bestKey = "deepstep-typing-bests:" + lang;
  const weakKey = "deepstep-weak-keys:" + lang;
  const [options, setOptions] = useState(() => {
    const previous = read(settingsKey, {});
    const next = { ...defaultTypingOptions, ...previous };
    if (!typingModes.some(([value]) => value === next.mode)) next.mode = "time";
    if (!durations.includes(next.duration)) next.duration = 30;
    if (!wordCounts.includes(next.count)) next.count = 25;
    if (typeof next.text !== "string") next.text = "";
    return next;
  });
  const [stats, setStats] = useState(() => read(weakKey, {}));
  const [history, setHistory] = useState(() => read(historyKey, []));
  const [records, setRecords] = useState(() => read(bestKey, {}));
  const [attempt, setAttempt] = useState({ id: 0, words: null, focus: false, practice: false });
  const problems = weakKeys(stats);
  const optionsKey = resultKey(options);
  const best = records[optionsKey] || 0;

  useEffect(() => { save(settingsKey, options); }, [settingsKey, options]);
  useEffect(() => { save(historyKey, history); }, [historyKey, history]);
  useEffect(() => { save(weakKey, stats); }, [weakKey, stats]);
  useEffect(() => { save(bestKey, records); }, [bestKey, records]);

  const record = useCallback((sample, score, seconds) => {
    setStats((current) => combineKeys(current, sample));
    if (attempt.practice) return;
    const item = { mode: options.mode, speed: score.speed, raw: score.raw,
      accuracy: score.accuracy, seconds: Math.round(seconds), at: Date.now() };
    setHistory((current) => [item, ...current].slice(0, 30));
    setRecords((current) => score.speed > (current[optionsKey] || 0)
      ? { ...current, [optionsKey]: score.speed } : current);
  }, [optionsKey, options.mode, attempt.practice]);

  function restart(words = null, focus = true, practice = false) {
    setAttempt((current) => ({ id: current.id + 1, words, focus, practice }));
  }

  function change(patch) {
    setOptions((current) => ({ ...current, ...patch }));
    restart(null, false);
  }

  const generated = options.mode === "time" || options.mode === "words";
  const canTrain = options.mode === "practice" ? problems.length > 0 : options.mode !== "custom" ||
    normalizeTypingText(options.text).length > 0;
  const modeOptions = options.mode === "time" ? durations : wordCounts;
  const count = options.mode === "time" ? options.duration : options.count;

  return <div className="typing-lab">
    <Link className="choice-pill inline-flex" to="/games/arena?mode=race">⚡ Гонка печати →</Link>
    <section className="stats-card typing-controls" aria-label="Настройки набора">
      <div className="choice-pills" role="group" aria-label="Режим набора">
        {typingModes.map(([mode, label]) => <button key={mode} type="button" className="choice-pill"
          aria-pressed={options.mode === mode} onClick={() => change({ mode })}>{label}</button>)}
      </div>
      <div className="typing-options">
        {(generated || options.mode === "practice") &&
          <div className="choice-pills" role="group" aria-label={options.mode === "time" ? "Время" : "Число слов"}>
            {modeOptions.map((value) => <button key={value} type="button" className="choice-pill"
              aria-pressed={count === value} onClick={() => change({ [options.mode === "time" ? "duration" : "count"]: value })}>
              {value}{options.mode === "time" ? " сек" : ""}
            </button>)}
          </div>}
        <div className="typing-flags" role="group" aria-label="Правила набора">
          {generated && <>
            <label><input type="checkbox" checked={options.punctuation} onChange={(event) => change({ punctuation: event.target.checked })} /> Пунктуация</label>
            <label><input type="checkbox" checked={options.numbers} onChange={(event) => change({ numbers: event.target.checked })} /> Цифры</label>
          </>}
          <label><input type="checkbox" checked={options.strict} onChange={(event) => change({ strict: event.target.checked })} /> Стоп на ошибке</label>
        </div>
      </div>
      {options.mode === "custom" && <label className="typing-own">Текст для набора
        <textarea rows={3} maxLength={1600} value={options.text}
          onChange={(event) => change({ text: event.target.value })} placeholder="Вставь или напиши текст для тренировки" />
      </label>}
    </section>

    {canTrain ? <TypingRound key={attempt.id} lang={lang} options={options} problems={problems} attempt={attempt}
      best={best} onRestart={restart} onFinished={record} />
      : <p className="stats-card typing-empty" role="status">{options.mode === "practice"
        ? "Заверши тест с ошибками, чтобы собрать список слабых клавиш."
        : "Добавь свой текст, чтобы начать тренировку."}</p>}

    <div className="typing-summary">
      <section className="stats-card typing-detail">
        <h2>Слабые клавиши</h2>
        {problems.length > 0 ? <>
          <ul className="typing-key-list">{problems.slice(0, 8).map(([letter, [attempts, mistakes]]) => <li key={letter}>
            <kbd>{letter}</kbd> <small>{mistakes}/{attempts}</small>
          </li>)}</ul>
          {options.mode !== "practice" && <button type="button" className="choice-pill" onClick={() => change({ mode: "practice" })}>
            Тренировать слабые клавиши
          </button>}
        </> : <p>Буквы и сочетания появятся после теста с ошибками.</p>}
      </section>
      <section className="stats-card typing-detail">
        <h2>Последние попытки</h2>
        {history.length > 0 ? <ul className="typing-history">
          {history.slice(0, 5).map((item, index) => <li key={item.at + ":" + index}>
            <span>{modeName(item.mode)} <small>{item.seconds} сек</small></span>
            <span><strong>{item.speed} WPM</strong> <small>· {item.accuracy}%</small></span>
          </li>)}
        </ul> : <p>Результаты сохраняются в этом браузере.</p>}
      </section>
    </div>
  </div>;
}

function TypingRound({ lang, options, problems, attempt, best, onRestart, onFinished }) {
  const deckKey="deepstep-passages-v46:"+lang;
  const [selection]=useState(()=>{
    if(attempt.words)return {words:attempt.words};
    if(options.mode==="passage"){
      const seen=read(deckKey,[]);
      return nextPassage(typingText[lang],Array.isArray(seen)?seen:[]);
    }
    return {words:makeTypingWords(typingText[lang],lang,options,problems)};
  });
  useEffect(()=>{if(selection.seen)save(deckKey,selection.seen)},[deckKey,selection]);
  const {words}=selection;
  const [round, setRound] = useState(initialRound);
  const [focused, setFocused] = useState(false);
  const [composition, setComposition] = useState(null);
  const input = useRef(null);
  const composing = useRef(false);
  const recorded = useRef(false);
  const nextButton = useRef(null);
  const timeLimit = options.mode === "time" && !attempt.practice ? options.duration * 1000 : null;
  const finished = round.end !== null;
  const elapsed = round.start === null ? 0 : ((round.end ?? round.now) - round.start) / 1000;
  const score = typingScore(words, round, elapsed);
  const active = round.entries.length - 1;
  const current = round.entries[active];
  const total = timeLimit ? Math.ceil(Math.max(0, timeLimit / 1000 - elapsed)) : words.length;
  const completed = Math.min(words.length, active + Number(round.complete));
  const progress = timeLimit ? Math.min(1, elapsed * 1000 / timeLimit) : completed / words.length;

  useEffect(() => {
    if (attempt.focus || (attempt.id === 0 && window.matchMedia("(pointer: fine)").matches)) {
      input.current?.focus({ preventScroll: true });
    }
  }, [attempt.focus, attempt.id]);

  useEffect(() => {
    if (round.start === null || finished) return;
    const interval = window.setInterval(() => {
      const now = performance.now();
      setRound((previous) => {
        if (previous.end !== null) return previous;
        const deadline = timeLimit ? previous.start + timeLimit : Infinity;
        const tick = Math.min(now, deadline);
        const seconds = (tick - previous.start) / 1000;
        let samples = previous.samples;
        if (Math.floor(seconds) > (samples.at(-1)?.second || 0)) {
          const stats = typingScore(words, previous, seconds);
          samples = [...samples, { second: Math.floor(seconds), speed: stats.speed, raw: stats.raw }];
        }
        return { ...previous, now: tick, end: now >= deadline ? deadline : null, samples };
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [finished, round.start, timeLimit, words]);

  useEffect(() => {
    if (!finished || recorded.current) return;
    recorded.current = true;
    nextButton.current?.focus({ preventScroll: true });
    if (round.typed) onFinished(round.keyStats, score, elapsed);
  }, [elapsed, finished, onFinished, round.keyStats, round.typed, score]);

  function type(value) {
    const now = performance.now();
    setRound((previous) => {
      if (previous.end !== null || value === previous.entries.at(-1)) return previous;
      const start = previous.start ?? now;
      const deadline = timeLimit ? start + timeLimit : Infinity;
      if (now >= deadline) return { ...previous, now: deadline, end: deadline };
      const next = editTyping(previous, words, value, options.strict, lang);
      if (previous.start === null && next.typed === 0) return previous;
      return { ...next, start, now, end: next.complete ? now : null };
    });
  }

  const back = useCallback(() => {
    setRound((currentRound) => {
      if (currentRound.end !== null || currentRound.entries.length === 1 || currentRound.entries.at(-1)) return currentRound;
      return { ...currentRound, entries: currentRound.entries.slice(0, -1) };
    });
  }, []);

  useEffect(() => {
    const field = input.current;
    if (!field || finished) return;
    function backOnMobile(event) {
      if (event.inputType === "deleteContentBackward" && !field.value && !event.isComposing) {
        event.preventDefault();
        back();
      }
    }
    field.addEventListener("beforeinput", backOnMobile);
    return () => field.removeEventListener("beforeinput", backOnMobile);
  }, [back, finished]);

  function handleKey(event) {
    if (event.nativeEvent.isComposing || composing.current) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onRestart();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (current) type(current + " ");
    } else if (event.key === "Backspace" && current === "") {
      event.preventDefault();
      back();
    }
  }

  if (finished) {
    return <section className="stats-card typing-round" aria-labelledby="typing-results">
      <div className="typing-round-bar"><h2 id="typing-results">Результат</h2>
        <span>{attempt.practice ? "Работа над ошибками" : modeName(options.mode)} · {elapsed.toFixed(1)} сек</span></div>
      <div className="typing-metrics typing-results">
        <TypingStat value={score.speed} label="WPM" />
        <TypingStat value={score.raw} label="Темп с ошибками" />
        <TypingStat value={score.accuracy + "%"} label="Точность" />
        <TypingStat value={Math.max(best, attempt.practice ? 0 : score.speed)} label="Рекорд режима" />
      </div>
      <TypingChart samples={round.samples} score={score} seconds={elapsed} />
      <ul className="typing-character-count">
        <li>Верно <strong>{score.correct}</strong></li><li>Ошибочных клавиш <strong>{round.missed}</strong></li>
        <li>Лишних <strong>{score.extra}</strong></li><li>Пропущено <strong>{score.skipped}</strong></li>
      </ul>
      <div className="choice-pills">
        <button ref={nextButton} type="button" className="gradient-btn px-4 py-2" onClick={() => onRestart()}>Новый тест</button>
        <button type="button" className="choice-pill" onClick={() => onRestart(words, true, attempt.practice)}>Повторить текст</button>
        {score.mistakes.length > 0 && <button type="button" className="choice-pill" onClick={() => onRestart(
          Array.from({ length: Math.max(12, score.mistakes.length) }, (_, index) => score.mistakes[index % score.mistakes.length]), true, true,
        )}>Повторить ошибки</button>}
      </div>
    </section>;
  }

  return <section className="stats-card typing-round">
    <div className="typing-round-bar">
      <h2>{attempt.practice ? "Работа над ошибками" : "Тренировка"}</h2>
      <span>{options.strict ? "Исправь опечатку, чтобы продолжить" : "Пробел переключает слово"}</span>
    </div>
    <div className="typing-metrics">
      <TypingStat value={timeLimit ? total : completed + "/" + total} label={timeLimit ? "сек осталось" : "слов набрано"} />
      <TypingStat value={score.speed} label="WPM" />
      <TypingStat value={score.accuracy + "%"} label="Точность" />
      <TypingStat value={round.missed} label="Ошибки" />
    </div>
    <div className="typing-progress" aria-hidden="true"><span style={{ width: progress * 100 + "%" }} /></div>
    <div className="typing-stage" data-focused={focused} data-mistyped={options.strict && round.lastWrong} onClick={() => input.current?.focus({ preventScroll: true })}>
      <TypingBoard words={words} entries={round.entries} />
      <input ref={input} className="typing-input" type="text" aria-label="Ввод для тренировки печати"
        aria-describedby="typing-instruction typing-current-word" inputMode="text" enterKeyHint="next" lang={lang} dir="ltr"
        value={composition ?? current} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
        onPaste={(event) => event.preventDefault()} onDrop={(event) => event.preventDefault()}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onKeyDown={handleKey}
        onSelect={(event) => {
          const field = event.currentTarget;
          if (!composing.current && field.selectionStart !== field.value.length) field.setSelectionRange(field.value.length, field.value.length);
        }}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={(event) => {
          composing.current = false;
          setComposition(null);
          type(event.currentTarget.value);
        }}
        onChange={(event) => {
          if (composing.current) setComposition(event.currentTarget.value);
          else type(event.currentTarget.value);
        }} />
      <span className="sr-only" id="typing-current-word">Текущее слово {words[active]}</span>
    </div>
    <div className="typing-footer">
      <p id="typing-instruction">{focused ? (round.start === null ? "Начни набирать текст. Esc — новый тест." : "Esc — новый тест.")
        : "Нажми на текст, чтобы начать или продолжить."}</p>
      <button type="button" className="choice-pill" onClick={() => onRestart()}>Новый тест</button>
    </div>
  </section>;
}

function TypingStat({ value, label }) {
  return <div className="typing-stat"><strong>{value}</strong><span>{label}</span></div>;
}

const TypingWord = memo(function TypingWord({ word, entry, current, submitted }) {
  const typed = Array.from(entry || "");
  const letters = Array.from(word);
  const incorrect = submitted && entry !== word;
  return <span className="typing-word" data-current={current || undefined} data-incorrect={incorrect || undefined}>
    {letters.map((letter, index) => <span key={index} data-caret={current && index === typed.length || undefined}
      data-letter={index < typed.length ? (typed[index] === letter ? "correct" : "wrong") :
        incorrect ? "missing" : undefined}>{letter}</span>)}
    {typed.slice(letters.length).map((letter, index) => <span key={letters.length + index} data-letter="extra">{letter}</span>)}
    {current && typed.length >= letters.length && <span className="typing-end" data-caret />}
  </span>;
});

const TypingBoard = memo(function TypingBoard({ words, entries }) {
  const viewport = useRef(null);
  const lines = useRef(null);
  const cursor = useRef(null);

  const placeCursor = useCallback(() => {
    const anchor = lines.current?.querySelector("[data-caret]");
    if (!anchor || !viewport.current || !cursor.current) return;
    const start = lines.current.getBoundingClientRect();
    const box = anchor.getBoundingClientRect();
    const top = box.top - start.top;
    cursor.current.style.transform = `translate3d(${box.left - start.left}px, ${top}px, 0)`;
    viewport.current.scrollTop = Math.max(0, top - box.height * 1.5);
  }, []);

  useLayoutEffect(placeCursor, [entries, placeCursor, words]);
  useEffect(() => {
    const resize = new ResizeObserver(placeCursor);
    resize.observe(viewport.current);
    return () => resize.disconnect();
  }, [placeCursor]);

  return <div ref={viewport} className="typing-viewport" aria-hidden="true">
    <div ref={lines} className="typing-lines">
      <span ref={cursor} className="typing-cursor" />
      {words.map((word, index) => <TypingWord key={index} word={word}
        entry={entries[index]} current={index === entries.length - 1} submitted={index < entries.length - 1} />)}
    </div>
  </div>;
});

function TypingChart({ samples, score, seconds }) {
  if (samples.length < 2) return null;
  const values = [{ second: 0, speed: 0, raw: 0 }, ...samples, { second: seconds, ...score }];
  const max = Math.max(10, ...values.map((point) => Math.max(point.raw, point.speed)));
  function area(key) {
    const points = values.map((point) => `${point.second / seconds * 100}% ${100 - point[key] / max * 100}%`);
    return "polygon(0% 100%, " + points.join(", ") + ", 100% 100%)";
  }
  return <figure className="typing-chart">
    <figcaption>Темп по ходу теста <small>{max} WPM</small></figcaption>
    <div className="typing-graph" aria-hidden="true">
      <div className="typing-chart-raw" style={{ clipPath: area("raw") }} />
      <div className="typing-chart-speed" style={{ clipPath: area("speed") }} />
    </div>
    <div className="typing-chart-legend"><span><i /> WPM</span><span><i /> Темп с ошибками</span></div>
  </figure>;
}
