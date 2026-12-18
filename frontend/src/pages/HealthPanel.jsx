import {useEffect,useState} from "react";
import {api} from "../api/client";

export default function HealthPanel(){
 const [data,set]=useState(null);
 const [issue,warn]=useState(false);
 const [revision,refresh]=useState(0);
 useEffect(()=>{
   const c=new AbortController();
   async function check(){
     try{
       const next=await api("/system-status/",{signal:c.signal});
       if(!c.signal.aborted){set(next);warn(false)}
     }catch{if(!c.signal.aborted)warn(true)}
   }
   check();
   const timer=setInterval(()=>{if(!document.hidden)check()},60000);
   return ()=>{clearInterval(timer);c.abort()};
 },[revision]);
 return <section className="rounded-3xl p-5 space-y-4 text-white bg-slate-900">
   <div className="flex flex-wrap items-center justify-between gap-3">
     <h2 className="font-bold text-xl">Состояние DeepStep</h2>
     <button className="choice-pill" onClick={()=>refresh(n=>n+1)}>Обновить</button>
   </div>
   {issue?<p role="alert">Не удалось получить свежие показатели.</p>:!data?<p>Проверяю…</p>:
   <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {[
     ["API","На связи"],
     ["База данных",data.database?data.latency+" мс":"Недоступна",!data.database],
     ["Свободно на диске",data.free+" из "+data.total+" МБ",data.free<1024],
     ["Память веб-процесса",data.memory==null?"Нет данных":data.memory+" МБ"],
     ["Конфигурация TURN",data.turn?"Задана":"Не задана",!data.turn],
     ["Последняя проверенная копия",data.latest?new Date(data.latest*1000).toLocaleString("ru"):"Копий пока нет",!data.latest]
    ].map(([label,value,bad])=><div key={label} className="bg-slate-800 rounded-2xl p-4">
      <small>{label}</small><p className={bad?"text-orange-300":"text-teal-200"}>{value}</p>
    </div>)}
   </div>}
   {data && !issue && <details className="rounded-2xl border border-slate-600 p-4" open={Boolean(data.failures?.total)}>
     <summary className="cursor-pointer font-bold">Ошибки API · 7 дней (UTC) · {data.failures?.total ?? "нет данных"}</summary>
     {!data.failures ? <p role="status">Журнал недоступен</p> : <>
       <p className="my-2 text-sm text-slate-300">До 10 самых частых групп ответов 5xx с момента включения журнала. Время последнего сбоя указано по местному времени.</p>
       {data.failures.total === 0 && <p className="text-teal-200">Сбоев не зарегистрировано</p>}
       <ol className="divide-y divide-slate-700">
         {data.failures.groups.map(row => <li key={row.method+row.route+row.status} className="flex flex-wrap items-center gap-3 py-3">
           <strong className="rounded-lg bg-orange-950 px-2 py-1 text-orange-200">{row.status}</strong>
           <code className="min-w-0 flex-1 break-all">{row.method} /{row.route}</code>
           <b className="text-teal-200">× {row.count}</b>
           <time className="text-sm text-slate-300" dateTime={row.latest}>{new Date(row.latest).toLocaleString("ru")}</time>
         </li>)}
       </ol>
     </>}
   </details>}
 </section>;
}