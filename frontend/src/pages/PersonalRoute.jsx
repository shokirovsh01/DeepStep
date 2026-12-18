import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {api} from "../api/client";

export default function PersonalRoute(){
 const [data,set]=useState(null);
 const [queue,start]=useState([]);
 const [answer,pick]=useState(null);
 const [progress,track]=useState(null);
 const [today]=useState(()=>new Date());
 useEffect(()=>{
   const c=new AbortController();
   api("/personal-route/",{signal:c.signal}).then(set).catch(()=>{if(!c.signal.aborted)set({error:true})});
   return ()=>c.abort();
 },[]);
 if(!data)return <p>Луми изучает результаты…</p>;
 if(data.error)return <p>Не удалось загрузить маршрут. Обнови страницу при подключении.</p>;
 const {topics,questions}=data;
 const targets=topics.filter(t=>questions.some(q=>q.topic===t.name));
 const q=queue[0];
 function train(name){
   const batch=questions.filter(item=>!name||item.topic===name).slice(0,10);
   start(batch);pick(null);track({count:batch.length,score:0});
 }
 return <section className="rounded-3xl p-5 space-y-4 text-white" style={{background:"radial-gradient(ellipse at top right,#443564,transparent 65%),#101931"}}>
  <h2 className="text-xl font-bold">Луми · Карта ошибок</h2>
  <p>Последние 100 тестов · ошибки / ответы. В тренировке — вопросы, на которые ты в последний раз ответил неверно.</p>
  <div className="grid gap-3 sm:grid-cols-2">{topics.map(t=><div key={t.name}>
    <div>{t.name} · {t.errors} / {t.count}</div>
    <div className="rounded-full bg-slate-700 overflow-hidden"><div style={{width:100*t.errors/t.count+"%",height:7,background:"linear-gradient(90deg,#83dbff,#ff998c)"}}/></div>
  </div>)}</div>
  <h3 className="font-bold">Маршрут на ближайшие 7 дней</h3>
  <div className="flex gap-2 flex-wrap">{Array.from({length:7},(_,i)=>{
    const date=new Date(today);date.setDate(today.getDate()+i);
    const t=targets[i%targets.length];
    const label=date.toLocaleDateString("ru",{weekday:"short",day:"numeric",month:"short"});
    return t?<button key={i} className="rounded-xl border border-indigo-400 p-3" onClick={()=>train(t.name)}>{label} · {t.name}</button>:
    <Link className="choice-pill" key={i} to={["/daily","/learning-paths","/challenges"][i%3]}>{label} · {["Задание дня","Урок","Тест"][i%3]}</Link>
  })}</div>
  {questions.length>0&&<button className="gradient-btn p-3 rounded-xl" onClick={()=>train()}>Повторить ошибки · до 10 вопросов</button>}
  {q?<article className="space-y-3"><strong>{q.topic} · {q.text}</strong>
    {q.options.map((o,i)=><button className="block w-full text-left rounded-xl p-3 bg-slate-800" key={i} disabled={answer!==null} onClick={()=>pick(i)}>{answer!==null&&(i===q.correct?"✓ ":answer===i?"✗ ":"")}{o}</button>)}
    {answer!==null&&<><p>{answer===q.correct?"Верно. ":"Правильный ответ — "+q.options[q.correct]+". "}{q.explanation}</p>
    <button className="choice-pill" onClick={()=>{track({...progress,score:progress.score+Number(answer===q.correct)});start(queue.slice(1));pick(null)}}>Дальше</button></>}
  </article>:progress&&<p role="status">Верно {progress.score} из {progress.count}. Тренировка не меняет оценку за тест.</p>}
 </section>
}