import {useState,useRef,useEffect} from "react";
import {Link} from "react-router-dom";
import topics,{newExercise} from "./lessonBank";
import {Alien} from "./Lumi";
import {useLumiSpeech} from "./useLumiSpeech";
import {inVoiceRoom} from "../components/radioEngine";
import PageIntro from "../components/PageIntro";

const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
const units="ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать".split(" ");
const tens="0 1 двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто".split(" ");
function number(text){
  const value=text.trim().toLowerCase().replace(/[.!?]$/,"").replace(/^ответ\s+/,"").replace(/\s+/g," ");
  if(/^\d+$/.test(value))return Number(value);
  for(let i=0;i<=162;i++){
    const n=i%100;
    const words=[i>=100?"сто":"",n>=20?tens[Math.floor(n/10)]:"",n<20?(n||!i?units[n]:""):n%10?units[n%10]:""].filter(Boolean).join(" ");
    if(value===words)return i;
  }
  return null;
}
function spoken(text){
  return text.replace(/м\/с²/g,"метрах в секунду в квадрате").replace(/H₂O/g,"аш два о")
    .replace(/\by\b/g,"игрек").replace(/−/g," минус ").replace(/ г\/моль/g," грамм на моль")
    .replace(/(\d) м /g,"$1 метров ").replace(/(\d) с\./g,"$1 секунд.").replace(/(\d) В,/g,"$1 вольт,")
    .replace(/(\d) Н,/g,"$1 ньютонов,").replace(/(\d) г /g,"$1 грамм ");
}
export default function OralExam(){
  const initial=new URLSearchParams(location.search).get("subject");
  const [subject,setSubject]=useState(Object.hasOwn(topics,initial)?initial:"algebra");
  const [questions,setQuestions]=useState([]);
  const [answers,setAnswers]=useState([]);
  const [text,setText]=useState("");
  const [listening,setListening]=useState(false);
  const [error,setError]=useState("");
  const mic=useRef(null);
  const q=questions[answers.length];
  const missed=questions.filter((item,i)=>answers[i]!==item.answer);
  const message=q?spoken(q.prompt):questions.length?"Верных ответов "+(questions.length-missed.length)+" из "+questions.length+".":"Выбери предмет. Я задам по одному вопросу на каждую тему. Отвечай одним числом.";
  const voice=useLumiSpeech(message,null,!questions.length,true);
  function cancel(){
    const current=mic.current;
    mic.current=null;
    current?.abort();
    setListening(false);
  }
  useEffect(()=>{
    function hide(){if(document.hidden)cancel()}
    document.addEventListener("visibilitychange",hide);
    window.addEventListener("deepstep:voice-start",cancel);
    return ()=>{
      document.removeEventListener("visibilitychange",hide);
      window.removeEventListener("deepstep:voice-start",cancel);
      const current=mic.current;
      mic.current=null;
      current?.abort();
    };
  },[]);
  function listen(){
    if(inVoiceRoom()){setError("Сначала выйди из голосовой комнаты.");return}
    voice.stop();
    setError("");
    try{
      const session=new Recognition();
      mic.current=session;
      session.lang="ru-RU";
      session.onresult=e=>{
        if(mic.current!==session)return;
        setText(e.results[0][0].transcript);
        cancel();
      };
      session.onerror=e=>{
        if(mic.current!==session)return;
        setError(e.error==="not-allowed"?"Доступ к микрофону закрыт. Введи ответ вручную.":"Не расслышал. Попробуй снова или напиши число.");
        mic.current=null;
        setListening(false);
      };
      session.onend=()=>{if(mic.current===session){mic.current=null;setListening(false)}};
      setListening(true);
      session.start();
    }catch{cancel();setError("Голосовой ввод недоступен. Введи число вручную.")}
  }
  function start(lessons){
    cancel();setText("");setError("");setAnswers([]);
    const next=lessons.map(lesson=>({lesson,...newExercise(lesson)}));
    setQuestions(next);

  }
  const score=questions.length-missed.length;
  return <section className="mx-auto max-w-3xl space-y-4">
    <PageIntro title="Устный экзамен" description={q?topics[subject].name+" · Вопрос "+(answers.length+1)+" из "+questions.length:"Практика с Луми"}/>
    <aside className="lumi" data-speaking={!!voice.speaking} data-mood={listening?"think":!q&&score?"win":"idle"}>
      <Alien mood={listening?"think":!q&&score?"win":"idle"}/>
      <div className="lumi-copy"><strong>{listening?"Луми слушает…":"Луми · экзаменатор"}</strong>
        <p aria-live="polite">{q?q.prompt:message}</p>{!!questions.length&&!listening&&voice.controls}</div>
    </aside>
    {!questions.length?<div className="space-y-4">
      <div className="choice-pills">{Object.keys(topics).map(id=><button key={id} className="choice-pill" aria-pressed={id===subject} onClick={()=>setSubject(id)}>{topics[id].name}</button>)}</div>
      <button className="gradient-btn rounded-xl p-3" onClick={()=>start(topics[subject].lessons)}>Начать экзамен</button>
    </div>:q?<form className="stats-card space-y-4 rounded-2xl p-4" onSubmit={e=>{
      e.preventDefault();
      if(listening)return;
      const answer=number(text);
      if(answer===null){setError("Нужно одно целое число без единиц измерения.");return}
      setAnswers([...answers,answer]);setText("");setError("");
    }}>
      {Recognition?<><button type="button" className="choice-pill" aria-pressed={listening} onClick={listening?cancel:listen}>{listening?"Остановить запись":"Ответить голосом"}</button>
      <p className="text-sm">Браузер может отправить речь в свой сервис распознавания. Проверь число перед отправкой.</p></>:<p>В этом браузере доступен ответ с клавиатуры.</p>}
      <label className="grid gap-2">Ответ одним числом<input className="min-w-0 rounded-xl border p-3" inputMode="numeric" value={text} disabled={listening} onChange={e=>{setText(e.target.value);setError("")}}/></label>
      {error&&<p role="alert">{error}</p>}
      <button className="gradient-btn rounded-xl p-3" disabled={!text.trim()||listening}>{answers.length+1===questions.length?"Завершить экзамен":"Следующий вопрос →"}</button>
    </form>:<>
      {questions.map(({lesson,prompt,answer,ways},i)=><article className="stats-card space-y-2 rounded-xl p-4" key={lesson.id}>
        <strong>{answers[i]===answer?"✓ Верно":"Повтори тему"} · {lesson.title}</strong>
        <p>{prompt}</p><p>Твой ответ — {answers[i]}. Правильный — {answer}.</p>
        <p>{ways[0]}</p><details><summary>Другое объяснение</summary>{ways[1]}</details>
        <Link className="choice-pill" to={"/learning-paths?subject="+subject+"&lesson="+lesson.id}>Открыть урок →</Link>
      </article>)}
      {!!missed.length&&<button className="gradient-btn rounded-xl p-3" onClick={()=>start(missed.map(item=>item.lesson))}>Повторить сложные темы</button>}
    </>}
    <div className="choice-pills">{!!questions.length&&<button className="choice-pill" onClick={()=>start([])}>{q?"Прервать":"Новый экзамен"}</button>}
    <Link className="choice-pill" to="/exam-plan">План подготовки →</Link></div>
  </section>;
}
