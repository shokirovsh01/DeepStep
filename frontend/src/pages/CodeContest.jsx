import {useEffect,useState} from "react";
import {api} from "../api/client";

export default function CodeContest(){
 const [data,set]=useState(null);
 const [error,warn]=useState("");
 const [busy,wait]=useState(false);
 useEffect(()=>{
   const c=new AbortController();
   api("/code-contest/",{signal:c.signal}).then(set).catch(()=>{if(!c.signal.aborted)warn("Турнир недоступен")});
   return ()=>c.abort();
 },[]);
 async function submit(e,index){
   e.preventDefault();wait(true);warn("");
   try{set(await api("/code-contest/",{method:"POST",body:{day:data.day,index,answer:Number(e.target.elements.answer.value)}}))}
   catch{warn("Обнови страницу и проверь участие в клане.")}
   finally{wait(false)}
 }
 return <section className="space-y-3"><h2>Кубок кланов · SQL и Python</h2>
 <p>Определи вывод кода. Один ответ на задачу, один балл за верный ответ. Новые задачи ежедневно, новый турнир по понедельникам по Душанбе.</p>
 {error&&<p role="alert">{error}</p>}
 {data&&<><p>{data.locked?"Смена команды доступна со следующей недели":data.team||"Для участия вступи в клан"} · {data.day}</p>
 <div className="grid gap-3 md:grid-cols-2">{data.tasks.map((t,i)=><form className="rounded-xl p-4 bg-slate-900 text-white space-y-2" key={i} onSubmit={e=>submit(e,i)}>
 <strong>{t.lang}</strong><pre className="whitespace-pre-wrap break-all">{t.code}</pre>
 {t.result==null?<><input className="rounded-lg bg-slate-800 p-2 max-w-full" required type="number" name="answer" aria-label="Вывод кода" placeholder="Число"/> <button disabled={busy||!data.team||data.locked} className="choice-pill">Ответить</button></>:<p>{t.result?"✓ +1 балл":"Ошибка · 0 баллов"}</p>}</form>)}</div>
 <h3>Командный зачёт недели</h3>{data.ranking.map((r,i)=><p key={i}>{i+1}. {r.name} · {r.points}</p>)}</>}
 </section>
}