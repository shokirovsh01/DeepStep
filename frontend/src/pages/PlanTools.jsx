import {useState} from "react";
import {Link} from "react-router-dom";
import {api} from "../api/client";

import "./plans.css";

import {usePlan,reload,post,date,endpoint} from "./usePlan";
function Summary({plan}){
 const {tier,ends,limits,used}=plan;
 return <article data-tier={tier}>
   <strong>✦ DeepStep {tier}</strong>
   <p>{ends?"Тестовый доступ до "+date(ends):"Без ограничения срока"}</p>
   <progress value={Math.min(used,limits.projects)} max={limits.projects}/>
   <p>Проекты · {used} из {limits.projects} · свободно {Math.max(0,limits.projects-used)}</p>
   <p>До {limits.versions} версий на проект · {limits.kib} КиБ на версию</p>
   {used>limits.projects&&<p>Лимит превышен. Все версии доступны для чтения и экспорта.</p>}
 </article>
}

export function PlanCard(){
 const {plan,issue}=usePlan();
 return <section className="plans36">{issue&&<p role="alert">{issue}</p>}{plan&&<Summary plan={plan}/>}
 <Link to="/plans">Тарифы и облачные проекты →</Link></section>
}

function Assignment({plan,admin=false,onChange}){
 const [busy,lock]=useState(false),[message,say]=useState("");
 async function run(action,tier,days){
   const label={assign:"Назначить "+tier+" на "+days+" дн.",cancel:"Отменить доступ сейчас",refund:"Имитировать возврат и завершить доступ"}[action];
   if(!window.confirm(label+" для "+plan.username+"? Денежных операций нет."))return;
   lock(true);
   try{
     const result=await post({username:plan.username,grant:plan.grant,key:crypto.randomUUID(),action,tier,days});
     onChange?.(result);
     reload();
     say("Действие выполнено · "+result.tier);
   }catch(e){say(e.data?.detail||"Не удалось изменить тариф. Обнови данные.")}
   finally{lock(false)}
 }
 return <fieldset disabled={busy}>
 {admin&&<form onSubmit={e=>{e.preventDefault();const f=e.target.elements;run("assign",f.tier.value,Number(f.days.value))}}>
 <label>Тестовый тариф<select name="tier"><option>Pro</option><option>Ultra</option></select></label>
 <label>Срок в днях<input name="days" type="number" min="1" max="365" defaultValue="30" required/></label>
 <button type="submit">Назначить</button></form>}
 {plan.grant&&<div><button onClick={()=>run("cancel")}>Отменить подписку</button>
 {admin&&<button onClick={()=>run("refund")}>Тест возврата</button>}</div>}
 <span role="status">{message}</span></fieldset>
}

export function PlanAdmin(){
 const [target,set]=useState(null),[issue,warn]=useState(""),[busy,lock]=useState(false);
 async function lookup(e){
   e.preventDefault();
   const name=e.target.elements.username.value.trim();
   set(null);warn("");
   if(!name)return;
   lock(true);
   try{set(await api(endpoint+"?username="+encodeURIComponent(name)))}
   catch{warn("Не удалось найти аккаунт.")}
   finally{lock(false)}
 }
 return <details className="plans36 stats-card rounded-2xl p-5"><summary>Тестовые подписки · Free, Pro, Ultra</summary>
 <p>Без списаний. Назначение заменяет текущий тариф и начинает срок заново.</p>
 <form onSubmit={lookup}><input name="username" placeholder="Имя пользователя" aria-label="Имя пользователя" required onChange={()=>set(null)} disabled={busy}/><button disabled={busy}>Проверить тариф</button></form>
 {issue&&<p role="alert">{issue}</p>}
 {target&&<><h3>{target.username}</h3><Summary plan={target}/><Assignment admin plan={target} onChange={result=>set({...target,...result})}/></>}
 </details>
}


export {Summary,Assignment};
