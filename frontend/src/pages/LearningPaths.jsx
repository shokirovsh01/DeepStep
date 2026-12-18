import {pack} from "./offlinePack";
import {useStars,downloadLessons} from "./useStars";
import Lumi from "./Lumi";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import PageIntro from "../components/PageIntro";
import topics, { newExercise } from "./lessonBank";
import { useAuth } from "../context/useAuth";

const panel = "stats-card max-w-3xl space-y-3 rounded-xl p-4";
const field = "rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700";

function ImportProgress({storageKey}){
 const [msg,say]=useState("");
 return <details><summary>Загрузить результаты из офлайн-набора</summary>
 <input type="file" accept=".json" onChange={async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
 if(file.size>32000)throw Error();
 const ids=JSON.parse(await file.text()).deepstepLessons;
 const allowed=Object.values(topics).flatMap(t=>t.lessons.map(l=>l.id));
 if(!Array.isArray(ids)||!ids.length||!ids.every(x=>allowed.includes(x)))throw Error();
 localStorage.setItem(storageKey,JSON.stringify([...new Set([...stored(storageKey),...ids])]));
 window.dispatchEvent(new Event("lesson-finished"));say("Результаты добавлены.");
 }catch{say("Нужен файл с результатами DeepStep.")}
 }}/><p role="status">{msg}</p></details>;
}
function stored(key) {
  try {
    const items = JSON.parse(localStorage.getItem(key));
    return Array.isArray(items) ? items : [];
  } catch { return []; }
}

export default function LearningPaths({ diagnostic = false }) {
  const [params, setParams] = useSearchParams();
  const resume=params.get("resume");
  const subject = Object.keys(topics).find(s=>topics[s].lessons.some(l=>l.id===resume)) || (Object.hasOwn(topics, params.get("subject")) ? params.get("subject") : "algebra");
  const section = topics[subject];
  const { user,loading } = useAuth();
  const {key,status}=useStars(user?.username);
  if(loading)return null;
  return <section className="space-y-5">
    <PageIntro title={diagnostic ? "Подобрать уровень" : "Маршруты по предметам"} />
    <div className="choice-pills">
      {Object.entries(topics).map(([slug, entry]) => (
        <button className="choice-pill" type="button" key={slug} aria-pressed={slug === subject}
          onClick={() => setParams({ subject: slug })}>{entry.name}</button>
      ))}
    </div>
    <button className="choice-pill" onClick={()=>downloadLessons(subject)}>Скачать теорию · TXT</button>
    <button className="choice-pill" onClick={()=>pack(subject)}>Офлайн-набор · теория и задачи (HTML)</button>
    <button className="choice-pill" onClick={()=>pack()}>Все предметы · HTML</button>
    <ImportProgress storageKey={key}/>
    <small role="status">{status}</small>
    {diagnostic ? <Diagnostic key={subject} subject={subject} section={section} /> :
      <RouteLessons key={JSON.stringify([key,subject,resume,params.get("lesson")])} subject={subject} section={section} storageKey={key} requested={resume||params.get("lesson")} />}
  </section>;
}

function RouteLessons({ subject, section, storageKey, requested }) {
  const [session, setCompleted] = useState([]);
  const completed = [...new Set([...stored(storageKey),...session])];
  const [active, setActive] = useState(section.lessons.find((item) => item.id === requested)
    || section.lessons.find((item) => !completed.includes(item.id)) || section.lessons[0]);
  const remember=id=>{
    try{
      localStorage.setItem(storageKey+":last",JSON.stringify({id,pending:true}));
      window.dispatchEvent(new Event("lesson24"));
    }catch{/* A private session may disable storage. */}
  };
  function finish(id) {
    remember(id);
    if (completed.includes(id)) return;
    const next = [...new Set([...stored(storageKey),...completed,id])];
    setCompleted(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); window.dispatchEvent(new Event("lesson-finished")); } catch { /* Progress stays in this session. */ }
  }
  return <>
    <p>{completed.filter((id) => section.lessons.some((item) => item.id === id)).length} / {section.lessons.length} тем пройдено</p>
    <div className="choice-pills">
      {section.lessons.map((item) => <button type="button" className="choice-pill" key={item.id}
        aria-pressed={active.id === item.id} onClick={() => {setActive(item);remember(item.id)}}>{completed.includes(item.id) ? "✓ " : ""}{item.title}</button>)}
    </div>
    <button className="choice-pill" onClick={()=>remember(active.id)}>Запомнить урок для продолжения</button>
    <Lesson key={active.id} lesson={active} onSolved={finish} />
    <Link to={"/diagnostic?subject=" + subject} className="choice-pill inline-flex">Подобрать уровень</Link>
  </>;
}

function Lesson({ lesson, onSolved }) {
  const [exercise, setExercise] = useState(() => newExercise(lesson));
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState("");
  const [hints, setHints] = useState(0);
  function check(event) {
    event.preventDefault();
    const correct = answer.trim() && Number(answer.replace(",", ".")) === exercise.answer;
    setStatus(correct ? "correct" : "incorrect");
    if (correct) onSolved(lesson.id);
  }
  return <article className={panel}>
    <h2 className="text-xl font-bold">{lesson.title}</h2>
    <Lumi task={exercise.prompt} context={lesson.title+" · подсказок взято "+hints+" · "+(status==="correct"?"решено":status==="incorrect"?"ошибка":"новая задача")}
      mood={status==="correct"?"win":status==="incorrect"||hints?"think":"idle"}
      message={status==="correct"?"Верно! Теперь попробуй похожую задачу без подсказок."
        : hints?"Попробуй применить этот шаг: "+exercise.hints[hints-1]
        : status==="incorrect"?"Давай проверим первый шаг. "+exercise.hints[0]
        :"Сначала прочитай условие. Что уже известно и что нужно найти?"}/><p>{lesson.theory}</p>
    <p className="font-semibold">{exercise.prompt}</p>
    <form className="flex flex-wrap gap-2" onSubmit={check}>
      <input value={answer} inputMode="decimal" aria-label="Ответ задачи" required
        className={field + " w-36"} onChange={(e) => setAnswer(e.target.value)} />
      <button className="gradient-btn rounded-lg px-3 py-2" type="submit">Проверить</button>
    </form>
    {status && <p role="status">{status === "correct" ? "Верно. Тема отмечена как пройденная." : "Ответ пока неверный. Загляни в подсказку."}</p>}
    <div className="flex flex-wrap gap-2">
      {hints < exercise.hints.length && <button type="button" className="choice-pill" onClick={() => setHints(hints + 1)}>Следующая подсказка</button>}
      <button type="button" className="choice-pill" onClick={() => {
        setExercise(newExercise(lesson, exercise.prompt)); setHints(0); setStatus(""); setAnswer("");
      }}>Похожая задача</button>
    </div>
    {hints > 0 && <ol className="list-decimal space-y-1 pl-5">{exercise.hints.slice(0,hints).map((hint) => <li key={hint}>{hint}</li>)}</ol>}
    <details><summary className="cursor-pointer">Два способа разбора</summary>
      <ol className="mt-2 list-decimal space-y-2 pl-5">{exercise.ways.map((way) => <li key={way}>{way}</li>)}</ol>
    </details>
  </article>;
}

function Diagnostic({ subject, section }) {
  const [grade, setGrade] = useState(8);
  const [questions, setQuestions] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  function start() {
    const sorted = [...section.lessons].sort((a, b) => Math.abs(a.level - grade) - Math.abs(b.level - grade));
    setQuestions(sorted.slice(0, 3).sort((a,b) => a.level-b.level).map((lesson) => ({ lesson, item: newExercise(lesson) })));
    setAnswers({}); setResult(null);
  }
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2">Класс <select className={field} value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
        {[5,6,7,8,9,10,11].map((value) => <option key={value}>{value}</option>)}
      </select></label>
      <button type="button" className="gradient-btn rounded-lg px-3 py-2" onClick={start}>Начать диагностику</button>
    </div>
    {questions && <form className={panel} onSubmit={(e) => {
      e.preventDefault();
      const missed = questions.filter(({ item }, index) => !answers[index]?.trim() || Number(answers[index].replace(",", ".")) !== item.answer);
      setResult({ score: questions.length - missed.length, lesson: missed[0]?.lesson || section.lessons.at(-1) });
    }}>
      {questions.map(({item}, index) => <label key={item.prompt} className="grid gap-1">{item.prompt}
        <input className={field + " w-36"} inputMode="decimal" required value={answers[index] || ""}
          onChange={(e) => setAnswers({ ...answers, [index]: e.target.value })} />
      </label>)}
      <button type="submit" className="choice-pill">Проверить уровень</button>
    </form>}
    {result && <section className={panel} role="status">
      <p>Результат · {result.score} / {questions.length}</p>
      <p>Начни с темы «{result.lesson.title}».</p>
      <Link to={"/learning-paths?subject=" + subject + "&lesson=" + result.lesson.id} className="choice-pill inline-flex">Открыть тему</Link>
    </section>}
  </div>;
}

