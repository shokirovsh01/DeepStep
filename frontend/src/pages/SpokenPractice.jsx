import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { compareDictation, dictationPhrases } from "./dictationText";

const card = "stats-card max-w-3xl space-y-3 rounded-xl p-4";
const primary = "gradient-btn rounded-lg px-4 py-2";

export function Dictation({ lang }) {
  const { user } = useAuth();
  return <DictationRound key={lang + ":" + (user?.username || "guest")} lang={lang} user={user} />;
}

function DictationRound({ lang, user }) {
  const [entries, setEntries] = useState([]);
  const [source, setSource] = useState("sample");
  const [position, setPosition] = useState(0);
  const [input, setInput] = useState("");
  const [result, setResult] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [audioError, setAudioError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const synth = window.speechSynthesis;
  useEffect(() => {
    if (!user) return;
    const request = new AbortController();
    api("/practice/vocabulary/", { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setEntries(data.items.filter((item) => item.language === lang));
    }).catch(() => { if (!request.signal.aborted) setLoadError(true); });
    return () => request.abort();
  }, [lang, user]);

  useEffect(() => { synth?.getVoices(); return () => synth?.cancel(); }, [synth]);

  const phrases = source === "saved" ? entries.map((item) => item.example.replace("___", item.word)) : dictationPhrases[lang];
  const phrase = phrases[position % phrases.length];
  function reset(next, index) {
    synth?.cancel();
    setSource(next); setPosition(index); setInput(""); setRevealed(false); setResult(null); setAudioError("");
  }

  function speak() {
    setAudioError("");
    if (!phrase) return;
    const voice = synth?.getVoices().find((item) => item.localService && item.lang.toLowerCase().split(/[-_]/)[0] === lang);
    if (!voice || !window.SpeechSynthesisUtterance) {
      setAudioError("В браузере пока нет доступного локального голоса для этого языка. Можно показать фразу и потренироваться по тексту.");
      return;
    }
    synth.cancel();
    const speech = new SpeechSynthesisUtterance(phrase);
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.rate = speed;
    speech.onerror = ({ error }) => {
      if (!["interrupted", "canceled"].includes(error)) setAudioError("Не удалось воспроизвести фразу. Попробуй ещё раз.");
    };
    synth.speak(speech);
  }

  return <section className={card}>
    <div className="choice-pills" aria-label="Источник фраз">
      <button type="button" className="choice-pill" aria-pressed={source === "sample"} onClick={() => reset("sample", 0)}>Готовые фразы</button>
      {user && <button type="button" className="choice-pill" aria-pressed={source === "saved"} disabled={!entries.length}
        onClick={() => reset("saved", 0)}>Мои слова · {entries.length}</button>}
    </div>
    {loadError && <p role="alert">Не удалось загрузить слова из твоего словаря.</p>}
    <p>Фраза {position % phrases.length + 1} из {phrases.length}. Прослушай её и запиши, как услышал.</p>
    <div className="choice-pills">
      <button className={primary} type="button" onClick={speak}>Прослушать фразу</button>
      <button className="choice-pill" type="button" aria-pressed={speed < 1} onClick={() => setSpeed(speed < 1 ? 1 : 0.72)}>Медленнее</button>
      <button className="choice-pill" type="button" onClick={() => synth?.pause()}>Пауза</button>
      <button className="choice-pill" type="button" onClick={() => synth?.resume()}>Продолжить звук</button>
      <button className="choice-pill" type="button" onClick={() => setRevealed((value) => !value)}>{revealed ? "Скрыть фразу" : "Показать фразу"}</button>
    </div>
    {audioError && <p role="alert">{audioError}</p>}
    {revealed && <blockquote className="rounded-lg border border-slate-400 p-3">{phrase}</blockquote>}
    <form className="grid gap-2" onSubmit={(event) => {
      event.preventDefault(); if (phrase && input.trim()) setResult(compareDictation(input, phrase));
    }}>
      <label className="grid gap-1">Твой диктант
        <textarea className="rounded-lg border border-slate-400 p-3" maxLength={500} rows={3} autoCorrect="off" spellCheck={false}
          value={input} required onChange={(event) => { setInput(event.target.value); setResult(null); }} />
      </label>
      <button type="submit" className={primary + " w-fit"}>Проверить диктант</button>
    </form>
    {result && <div className="space-y-2" role="status">
      <strong>{result.exact ? "Совпало." : result.marks.length ? "Есть расхождения." : "Проверь пробелы."}</strong>
      <p>Образец · {phrase}</p>
      {result.marks.length > 0 && <ul className="list-disc pl-5">{result.marks.map(([before, after], index) =>
        <li key={index}>{before || "Пропущено"} → {after || "Убрать"}</li>)}</ul>}
      <button className="choice-pill" type="button" onClick={() => reset(source, (position + 1) % phrases.length)}>Следующая фраза</button>
    </div>}
  </section>;
}

const dialogues = {
  coffee: { title: "В кафе", nodes: {
    start: ["Barista", "Hi! What can I get for you?", [
      ["Could I have a hot chocolate, please?", "hot", "Could I have…? — вежливый способ сделать заказ."],
      ["I'd like an iced tea, please.", "cold", "I'd like… — естественная вежливая просьба."],
      ["Give me the drink.", "unclear", "Напиток не назван, а просьба звучит резко. Лучше Could I have…?"],
    ]],
    hot: ["Barista", "Sure. Would you like whipped cream?", [
      ["Yes, please.", "bill", "Короткий вежливый ответ."], ["No, thank you.", "bill", "Так можно вежливо отказаться."],
    ]],
    cold: ["Barista", "Lemon or peach?", [
      ["Lemon, please.", "bill", "Можно ответить названием вкуса и please."], ["Peach, please.", "bill", "Можно ответить без полного предложения."],
    ]],
    unclear: ["Barista", "Which drink did you mean?", [
      ["Sorry, an iced tea, please.", "cold", "Теперь понятно, какой напиток нужен."], ["A hot chocolate, please.", "hot", "Ты уточнил заказ."],
    ]],
    bill: ["Barista", "That'll be four pounds. Cash or card?", [
      ["By card, please.", null, "By card означает «картой»."], ["In cash, please.", null, "In cash означает «наличными»."],
    ]],
  } },
  school: { title: "В школе", nodes: {
    start: ["Teacher", "Did you understand the homework?", [
      ["Could you go over question two again?", "explain", "To go over означает «разобрать, повторить»."],
      ["Yes. When is it due?", "deadline", "When is it due? — «Когда нужно сдать?»."],
      ["I don't understand the instructions.", "explain", "Ты ясно обозначил, что именно вызывает трудность."],
    ]],
    explain: ["Teacher", "Start by comparing the two graphs. Is that clearer?", [
      ["Yes, thank you. I'll try that.", "deadline", "Ты подтвердил, что следующий шаг понятен."],
      ["Could you show me an example?", "example", "Хороший способ попросить конкретную помощь."],
    ]],
    example: ["Teacher", "Look at the example on page ten.", [
      ["Thanks. I'll look at it after class.", "deadline", "I'll look at it after class — «Посмотрю после урока»."],
    ]],
    deadline: ["Teacher", "Please hand it in by Thursday.", [
      ["Got it. I'll hand it in on Thursday.", null, "By Thursday означает «не позднее четверга»."],
      ["Could I hand it in on Wednesday?", null, "Ты уточнил, можно ли сдать раньше."],
    ]],
  } },
  travel: { title: "В поездке", nodes: {
    start: ["Station clerk", "Hello. How can I help?", [
      ["Which platform does the train leave from?", "platform", "Leave from — «отправляться с»."],
      ["Could I buy a return ticket to York?", "ticket", "A return ticket — билет туда и обратно."],
      ["Is the train to York on time?", "delay", "On time значит «по расписанию, без опоздания»."],
    ]],
    platform: ["Station clerk", "Platform three, across the footbridge.", [
      ["Is there a lift?", "lift", "В британском английском лифт — lift."], ["Thank you for your help.", null, "Вежливое завершение разговора."],
    ]],
    lift: ["Station clerk", "Yes, it's to the left of the stairs.", [
      ["Thanks, I can see it now.", null, "To the left of the stairs — «слева от лестницы»."],
    ]],
    ticket: ["Station clerk", "When are you coming back?", [
      ["On Sunday afternoon.", null, "Перед названием дня используется on."], ["Tomorrow evening.", null, "Перед tomorrow предлог не нужен."],
    ]],
    delay: ["Station clerk", "It's running about ten minutes late.", [
      ["Thanks. Where can I wait?", null, "Running late здесь означает «опаздывает»."], ["Will I still make my connection?", null, "Make my connection — «успеть на пересадку»."],
    ]],
  } },
};

export function Dialogues() {
  const [topic, setTopic] = useState("coffee");
  const [position, setPosition] = useState("start");
  const [history, setHistory] = useState([]);
  const [pending, setPending] = useState(undefined);
  const scenario = dialogues[topic];
  const node = scenario.nodes[position];

  function reset(next) { setTopic(next); setPosition("start"); setHistory([]); setPending(undefined); }
  return <section className={card}>
    <div className="choice-pills" aria-label="Ситуация">
      {Object.entries(dialogues).map(([id, item]) => <button className="choice-pill" key={id} type="button"
        aria-pressed={id === topic} onClick={() => reset(id)}>{item.title}</button>)}
    </div>
    <ol className="space-y-3">
      {history.map(([speaker, greeting, phrase, note], index) => <li key={index} className="rounded-lg border border-slate-400 p-3">
        <p lang="en"><strong>{speaker}</strong> · {greeting}</p><p lang="en"><strong>You</strong> · {phrase}</p><p className="text-sm">{note}</p>
      </li>)}
    </ol>
    {node ? <>
      {pending === undefined && <p className="text-lg" aria-live="polite" lang="en"><strong>{node[0]}</strong> · {node[1]}</p>}
      {pending === undefined ? <div className="grid gap-2">{node[2].map(([phrase, next, note]) =>
        <button className="choice-pill language-answer" key={phrase} lang="en" type="button" onClick={() => {
          setHistory([...history, [node[0], node[1], phrase, note]]); setPending(next);
        }}>{phrase}</button>)}</div> : <button type="button" className={primary} onClick={() => {
        setPosition(pending); setPending(undefined);
      }}>{pending === null ? "Завершить разговор" : "Продолжить разговор"}</button>}
    </> : <div className="space-y-2">
      <p role="status">Разговор завершён. Твои реплики и пояснения остались выше.</p>
      <button type="button" className="choice-pill" onClick={() => reset(topic)}>Попробовать другой ответ</button>
    </div>}
  </section>;
}
