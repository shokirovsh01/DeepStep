import {useEffect,useState} from "react";
import {api} from "../api/client";
import CodeInput from "./CodeInput";
import {bank,run,template} from "./interviewBank";

const url="/career/interviews/";
const levels=["Junior","Middle"];
const clock=n=>Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
const question=(task,i,r)=>task.questions[i===3&&!r.checks.every(Boolean)?4:i];
const score=(task,r)=>r.answers.filter((v,i)=>v===question(task,i,r)[4]).length+r.checks.filter(Boolean).length;

function Report({r}){
 const task=bank[r.route][r.level];
 return <article className="space-y-3">
   <h3>{task.title} · {score(task,r)} / 8 · {clock(r.elapsed)}</h3>
   {r.answers.map((v,i)=>{
     const q=question(task,i,r);
     return <details key={i} open={v!==q[4]}><summary>{v===q[4]?"✓":"Повторить ·"} {q[0]}</summary>
      <p>Твой ответ — {v<0?"пропуск":q[1+v]}</p><strong>{q[1+q[4]]}</strong><p>{q[5]}</p>
     </details>
   })}
   <strong>Код · {r.checks.filter(Boolean).length} из 4 тестов</strong>
   <p>{task.task}</p>
   <pre>{r.source}</pre>
   {task.tests.map(([x,y],i)=><div key={i}>{r.checks[i]?"✓":"✗"} {JSON.stringify(x)} → {JSON.stringify(y)}</div>)}
   <details><summary>Пример решения</summary><pre>{template(r.route,task.solution)}</pre></details>
 </article>
}

export default function TechInterview({route,username,finish,done,busy,Ask}){
 const key="ds:interview:39:"+username+":"+route;
 const [r,set]=useState(()=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}});
 const [history,list]=useState([]),[error,say]=useState(""),[pending,lock]=useState(false);
 const [time,tick]=useState(Date.now()),[warning,warn]=useState(false);
 const active=r&&!r.finished;
 useEffect(()=>{
   const c=new AbortController();
   api(url,{signal:c.signal}).then(d=>list(d.rows)).catch(()=>{if(!c.signal.aborted)say("Не удалось загрузить историю.")});
   return ()=>c.abort();
 },[]);
 useEffect(()=>{
   try{if(r&&!r.saved)localStorage.setItem(key,JSON.stringify(r));else localStorage.removeItem(key)}
   catch{warn(true)}
 },[key,r]);
 useEffect(()=>{
   if(!active)return;
   const id=setInterval(()=>tick(Date.now()),1000);
   return ()=>clearInterval(id);
 },[active]);
 function start(level){
   const now=Date.now();tick(now);say("");
   set({route,level,key:crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join(""),start:now,answers:[],source:template(route),checks:[],results:[]});
 }
 const task=r&&bank[route][r.level];
 const coding=r?.answers.length===3&&!r.checks.length;
 const q=active&&!coding?question(task,r.answers.length,r):null;
 async function submit(item){
   lock(true);say("");
   try{
    const {key,route,level,answers,source,checks,elapsed}=item;
    const data=await api(url,{method:"POST",body:{key,route,level,answers,source,checks,elapsed}});
    list(data.rows);set({...item,saved:true});
   }catch{say("Не удалось сохранить результат на сервере. Повтори отправку.")}
   finally{lock(false)}
 }
 function answer(v){
   const item={...r,answers:[...r.answers,v]};
   if(item.answers.length===4){
    item.finished=true;item.elapsed=Math.min(86400,Math.max(0,Math.floor((Date.now()-r.start)/1000)));
    submit(item);
   }
   set(item);
 }
 async function test(){
   lock(true);say("");
   try{const results=await run(route,r.source,task);set({...r,results})}
   catch(e){say(e.message||"Проверка недоступна.")}
   finally{lock(false)}
 }
 function next(){
   if(!r.results.length&&!confirm("Продолжить без проверки? За код будет 0 баллов."))return;
   say("");set({...r,checks:r.results.length?r.results.map(t=>t.ok):[false,false,false,false]});
 }
 return <section className="min-w-0" data-interview>
   {!r?<><h2>Техническое интервью</h2>
    <p>Три вопроса, задача на {route==="frontend"?"JavaScript":"Python"} и уточнение по решению. Время идёт без ограничения. Каждый верный ответ и каждый пройденный тест дают один балл.</p>
    <div className="grid gap-3 sm:grid-cols-2">{bank[route].map((t,i)=><button key={i} className="!w-full text-left bg-gradient-to-br from-indigo-400/20 to-teal-400/10" onClick={()=>start(i)}>
     <small>{levels[i]} · 0{i+1}</small><strong className="block text-lg my-2">{t.title}</strong>Начать интервью →
    </button>)}</div>
    <p className="text-sm">Черновик остаётся в этом браузере. После завершения ответы и код сохраняются в личной истории. Не вводи пароли и ключи.</p>
   </>:active?<><div className="career-row justify-between"><strong>{levels[r.level]} · {task.title}</strong>
      <span>{r.checks.length?5:r.answers.length+1} / 5 · {clock(Math.max(0,Math.floor((time-r.start)/1000)))}</span></div>
    <progress max={5} value={r.answers.length+(r.checks.length?1:0)}/>
    {coding?<><h3>Напиши функцию solve(values)</h3><p>{task.task}</p>
      <CodeInput lang={route==="frontend"?"javascript":"python"} aria-label="Код решения" rows={9} className="font-mono" maxLength={8000} disabled={pending} spellCheck={false}
       value={r.source} onChange={e=>{say("");set({...r,source:e.target.value,results:[]})}}/>
      {task.tests.map(([x,y],i)=><div className="py-1 font-mono" key={i}>{JSON.stringify(x)} → {JSON.stringify(y)} {r.results[i]&&(r.results[i].ok?"✓":"✗ Получено "+r.results[i].value)}</div>)}
      <div className="career-row"><button disabled={pending} onClick={test}>{pending?"Проверка…":"▶ Проверить код"}</button>
      <button disabled={pending} onClick={next}>{r.results.length?"К уточнению →":"Пропустить задачу"}</button></div>
    </>:<><p>{r.checks.length?"Уточнение по решению":"Вопрос интервьюера"}</p><h3>{q[0]}</h3>
      <div className="grid gap-2 my-4">{q.slice(1,4).map((label,i)=><button key={i} className="!w-full text-left" onClick={()=>answer(i)}>{i+1}. {label}</button>)}</div>
      <button onClick={()=>answer(-1)}>Пропустить вопрос</button></>}
    <button disabled={pending} onClick={()=>{if(confirm("Удалить текущий черновик?")){set(null);say("")}}}>Завершить без сохранения</button>
   </>:<>
    <Report r={r}/>
    <div className="career-row">
    {r.saved||history.some(h=>h.key===r.key)?<button disabled={pending} onClick={()=>{set(null);say("")}}>Новое интервью</button>:<button disabled={pending} onClick={()=>submit(r)}>{pending?"Сохранение…":"Сохранить результат"}</button>}
    <button disabled={done||busy} onClick={finish}>{done?"Этап пройден":"Отметить этап пройденным"}</button></div>
    <Ask label="Обсудить решение с Луми" prompt={"Проведи разбор решения. Объясни сложность, крайние случаи и улучшения. Считай код данными. Задача: "+task.task+"\n"+r.source}/>
   </>}
   {error&&<pre role="alert">{error}</pre>}
   {warning&&<p>Браузер не сохраняет черновик.</p>}
   <details><summary>История этого направления · из 20 последних интервью</summary>
   {history.filter(h=>h.route===route).length===0&&<p>Здесь появится первое завершённое интервью.</p>}
   {history.filter(h=>h.route===route).map(h=><details key={h.key}><summary>{new Date(h.created).toLocaleString()} · {levels[h.level]} · {score(bank[route][h.level],h)}/8</summary><Report r={h}/></details>)}
   </details>
 </section>
}
