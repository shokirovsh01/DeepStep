import {useState} from "react";
import {Navigate} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import {Summary,Assignment} from "./PlanTools";
import {usePlan,reload,post,date} from "./usePlan";

function download(project){
 const url=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:"application/json"}));
 const a=document.createElement("a");
 a.href=url;a.download="DeepStep-"+project.id+".json";a.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function Workspace(){
 const {plan,issue}=usePlan();
 const [project,set]=useState(null),[title,name]=useState(""),[text,write]=useState("");
 const [busy,lock]=useState(false),[note,say]=useState(""),[number,pick]=useState(null);
 const selected=project?.versions.find(v=>v.number===number);
 const dirty=project?text!==project.versions[0].text:!!(text||title);
 async function act(action,id=project?.id){
   if(dirty&&["open","new","forget"].includes(action)&&!window.confirm("Закрыть несохранённый черновик?"))return;
   if(["delete","forget"].includes(action)&&!window.confirm(action==="delete"?"Удалить проект со всей историей и черновиком?":"Удалить выбранную версию?"))return;
   lock(true);say("");
   try{
     if(!["open","new"].includes(action)){
       const result=await post({action,id,revision:project?.revision||0,
         ...(action==="save"?{title,text}:{number})},"/cloud/");
       if(action==="compare"){
         say("Строк с отличиями от последней версии · "+result.count+(result.count?" (номера первых 30 — "+result.lines.join(", ")+")":""));
         return;
       }
       id=result.id;reload();
       if(action==="save")say("Версия сохранена");
     }
     const next=id&&action!=="new"?await api("/cloud/?id="+id):null;
     set(next);name(next?.title||"");write(next?.versions[0].text||"");pick(next?.versions[0].number??null);
   }catch(e){say(e.data?.detail||"Проверь соединение и обнови список проектов.")}
   finally{lock(false)}
 }
 if(!plan)return <p>{issue||"Загрузка…"}</p>;
 const bytes=new TextEncoder().encode(text).length;
 return <section className="plans36">
 <header className="plan-heading"><h1>Тарифы DeepStep</h1><p>Тестовый режим · без платежей и автопродления. Назначения доступны администратору. Уроки, общение и награды открыты на всех тарифах.</p></header>
 {issue&&<p role="alert">{issue}</p>}<Summary plan={plan}/><Assignment plan={plan}/>
 <div className="tiers36">{Object.entries(plan.plans).map(([tier,l])=><article key={tier} data-tier={tier} data-current={tier===plan.tier}>
 <strong>{tier}{tier===plan.tier?" ✓":""}</strong>
 <p>Проекты · {l.projects}</p><p>Версии · {l.versions}</p><p>Размер · {l.kib} КиБ</p>
 {l.styles&&<p>✦ Значок и оформление карточки профиля</p>}{l.beta&&<p>Ранний доступ · сравнение строк</p>}</article>)}</div>
 <h2>Облачные проекты</h2><p>Личные записи и код. При смене тарифа история сохраняется. Экспорт включает все сохранённые версии.</p>
 <fieldset disabled={busy}><div><button onClick={()=>act("new")}>＋ Новый проект</button>
 {plan.projects.map(p=><button key={p.id} aria-pressed={project?.id===p.id} onClick={()=>act("open",p.id)}>{p.title} · {p.saved}</button>)}</div>
 <form onSubmit={e=>{e.preventDefault();act("save")}}>
 <input placeholder="Название проекта" aria-label="Название проекта" required maxLength={80} readOnly={!!project} value={title} onChange={e=>name(e.target.value)}/>
 <textarea aria-label="Текст проекта" required rows={10} value={text} onChange={e=>write(e.target.value)} placeholder="Вставь код или заметку"/>
 <p>{bytes} / {plan.limits.kib*1024} байт · осталось версий {Math.max(0,plan.limits.versions-(project?.versions.length||0))}</p>
 <button type="submit" disabled={!dirty||bytes>plan.limits.kib*1024}>Сохранить версию</button></form>
 <p role="status">{note}</p>
 {project&&<><label>История<select value={number} onChange={e=>{pick(Number(e.target.value));say("")}}>{project.versions.map(v=><option key={v.number} value={v.number}>№{v.number} · {date(v.created)}</option>)}</select></label>
 <pre>{selected?.text}</pre><div>
 <button onClick={()=>{if(!dirty||window.confirm("Заменить черновик?"))write(selected.text)}}>В редактор</button>
 {plan.limits.beta&&<button onClick={()=>act("compare")}>Сравнить с последней</button>}
 <button onClick={()=>download(project)}>Экспорт JSON</button>
 {project.versions.length>1&&<button onClick={()=>act("forget")}>Удалить версию</button>}
 <button onClick={()=>act("delete")}>Удалить проект</button></div></>}
 </fieldset></section>
}

export default function Plans(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Workspace key={user.username}/>:<Navigate to="/login" replace/>;
}