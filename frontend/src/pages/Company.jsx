import {useEffect,useState} from "react";
import {Link,Navigate,useSearchParams} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import CodeInput from "./CodeInput";
import {bank,template,run} from "./interviewBank";
import "./career.css";
import "./company.css";

const path="/company/";
const states={todo:"Очередь",doing:"В работе",review:"На проверке",done:"Принято"};
const actions={assign:"Назначение",reschedule:"Перенос срока",start:"Начало работы",submit:"Сдача",return:"На доработку",comment:"Комментарий",approve:"Приёмка"};
const priority={high:"Высокий",normal:"Обычный",low:"Низкий"};
const specs={sum:bank.backend[0],duplicate:bank.backend[1],prices:bank.frontend[0]};
const date=v=>new Date(v).toLocaleString([], {day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
const local=v=>new Date(Date.parse(v)-new Date(v).getTimezoneOffset()*60000).toISOString().slice(0,16);
const late=(t,time)=>Date.parse(t.status==="done"||t.status==="review"?t.submitted:time)>Date.parse(t.due);
const person=(s,id)=>s.people.find(p=>p.id===id)?.username||(id?"Бывший участник":"Свободно");

export default function Company(){
 const {user,loading}=useAuth();
 const [params]=useSearchParams();
 if(loading)return null;
 if(!user)return <Navigate to="/login" state={{next:"/company"}} replace/>;
 const id=params.get("sprint");
 return <Office key={user.id+":"+id} id={id} team={params.get("team")}/>;
}

function Office({id,team}){
 const [data,set]=useState(null),[s,board]=useState(null),[index,pick]=useState(0);
 const [busy,lock]=useState(false),[msg,say]=useState("");
 const [params,navigate]=useSearchParams();
 const [filter,choose]=useState("all");
 function update(next){board(old=>!old||old.revision<=next.revision?next:old)}
 useEffect(()=>{
  const c=new AbortController();
  async function sync(){
   try{
    const next=await api(path+(id?"?sprint="+encodeURIComponent(id):""),{signal:c.signal});
    if(!c.signal.aborted){if(id)update(next);else set(next)}
   }catch(e){if(!c.signal.aborted){if([403,404].includes(e.status))board(null);say("Нет доступа или соединения. Проверь группу и обнови страницу.")}}
  }
  if(id)api(path,{signal:c.signal}).then(set).catch(()=>{if(!c.signal.aborted)say("Не удалось загрузить профиль.")});
  sync();
  const timer=setInterval(()=>{if(!document.hidden)sync()},id?6000:20000);
  return ()=>{clearInterval(timer);c.abort()};
 },[id]);
 async function act(action,body={}){
  if(busy)return false;
  lock(true);say("");
  try{
   const next=await api(path,{method:"POST",body:{action,...(id?{sprint:id,revision:s.revision,index}:{}),...body}});
   if(!id)navigate({sprint:next.id});else update(next);
   return true;
  }catch(e){
   say(e.data?.detail||"Проверь данные и повтори попытку.");
   if(e.status===409)try{update(await api(path+"?sprint="+id))}catch{say("Не удалось обновить доску.")}
   return false;
  }finally{lock(false)}
 }
 const me=data?.me,lead=s?.owner===me;
 const tasks=s?.tickets||[],done=tasks.filter(t=>t.status==="done");
 const group=data?.teams.find(g=>g.id===(s?.team||team));
 const shown=tasks.map((t,i)=>({...t,i})).filter(t=>filter==="all"||(filter==="mine"?t.person===me:late(t,s.server)));
 return <main className="career office">
  <header className="career-card">
   <div className="career-row"><Link to="/career">Карьера</Link>{id&&<Link to="/company">Все спринты</Link>}
   {s?.team&&<Link to={"/groups/"+s.team+"/chat"}>Чат команды</Link>}</div>
   <small>DEEPSTEP  /  IT-КОМПАНИЯ</small>
   <h1>{s?.name||"Командная разработка"}</h1>
   {s?<><p>{group?.title||"Личная практика"} · {lead?"Тимлид":"Разработчик"} · {s.closed?"Завершён "+date(s.closed):"До "+date(s.deadline)}</p>
    <progress value={done.length} max={tasks.length}/>
    <div className="career-row"><b>Принято {done.length} из {tasks.length}</b><span>В срок · {done.filter(t=>!late(t,s.server)).length}</span>
    {lead&&!s.closed&&<button disabled={busy||done.length!==tasks.length} onClick={()=>act("close")}>Завершить спринт</button>}</div></>:
    <p>Выпусти интернет-магазин за один спринт. Распредели задачи, проверь код и передай релиз команде.</p>}
  </header>
  {s&&!s.closed&&Date.parse(s.server)>Date.parse(s.deadline)&&<strong role="status">Срок спринта истёк. Доведи задачи до приёмки, чтобы увидеть итоги.</strong>}
  {msg&&<p role="alert" className="office-alert">{msg}</p>}
  {!data||id&&!s?<p role="status">{msg?"Загрузка приостановлена":"Загрузка…"}</p>:!id?<><form className="career-card" onSubmit={e=>{
     e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));if(!d.team)delete d.team;act("create",d);
   }}>
    <h2>Новый спринт</h2>
    <label>Название<input name="name" required maxLength={90} defaultValue="Орбита · запуск магазина"/></label>
    <div className="career-row"><label>Команда<select name="team" defaultValue={group?.owner_id===me?group.id:""}><option value="">Один · самопроверка</option>
     {data.teams.filter(g=>g.owner_id===me).map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select></label>
     <label>Длительность в днях<input style={{maxWidth:130}} type="number" min="1" max="30" defaultValue="7" name="days" required/></label></div>
    <p>Создать командный спринт может владелец группы. Для проверки требуется второй участник. Все участники группы увидят код и обсуждение.</p>
    <div className="career-row"><button className="primary40" disabled={busy}>Запустить спринт</button><Link to="/groups">Управление группами</Link></div>
   </form>
   <section className="career-card"><h2>Мои спринты</h2>
    {!data.rows.some(r=>!team||r.team_id===team)&&<p>Начни с трёх готовых задач на Python и JavaScript.</p>}
    {data.rows.filter(r=>!params.get("team")||r.team_id===team).map(r=><Link className="office-link" key={r.id} to={"/company?sprint="+r.id}>
      <strong>{r.name}</strong> · {data.teams.find(g=>g.id===r.team_id)?.title||"Личный"} · {r.closed?"Итоги":"до "+date(r.deadline)} →</Link>)}
    {team&&<Link to="/company">Показать все</Link>}
   </section></>:<>
    {s.closed&&<section className="career-card"><h2>Итоги релиза</h2>
     {s.people.map(p=><p key={p.id}>{p.username} · выполнено {done.filter(t=>t.author===p.id).length} · проверено {done.filter(t=>t.reviewer===p.id).length}</p>)}</section>}
    {lead&&!s.closed&&<details className="career-card"><summary>＋ Поставить задачу</summary>
     <form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,d=Object.fromEntries(new FormData(f));d.deadline=new Date(d.deadline).toISOString();if(await act("add",d)){pick(tasks.length);choose("all");f.reset()}}}>
      <label>Заголовок<input required maxLength={90} name="name"/></label>
      <label>Условие и критерии приёмки<textarea name="text" maxLength={1200} required/></label>
      <div className="career-row"><label>Язык<select name="language"><option value="python">Python</option><option value="javascript">JavaScript</option></select></label>
      <label>Приоритет<select name="priority">{Object.entries(priority).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label>Срок<input type="datetime-local" required name="deadline" defaultValue={local(s.deadline)} max={local(s.deadline)}/></label>
      <button disabled={busy}>Создать задачу</button></div>
     </form></details>}
    <div className="career-row">{[["all","Все"],["mine","Мои"],["late","Просроченные"]].map(([k,v])=><button key={k} aria-pressed={filter===k} onClick={()=>choose(k)}>{v}</button>)}</div>
    <div className="office-board">{Object.entries(states).map(([k,v])=><section key={k}><strong>{v} · {shown.filter(t=>t.status===k).length}</strong>
     {shown.filter(t=>t.status===k).map(t=><button key={t.i} aria-pressed={index===t.i} onClick={()=>{pick(t.i);say("");document.getElementById("ticket40")?.scrollIntoView({block:"center"})}}>
       <small>#{t.i+1} · {priority[t.priority]}</small><b>{t.name}</b><small>{person(s,t.person)}</small>
       <small>{late(t,s.server)?"⚠ Просрочено · ":""}{date(t.due)}</small></button>)}
    </section>)}</div>
    <Ticket key={id+":"+index+":"+(tasks[index]?.submitted||"new")} {...{s,index,me,lead,busy,act}}/>
   </>}
 </main>
}

function Ticket({s,index,me,lead,busy,act}){
 const t=s.tickets[index],mine=t.person===me,edit=mine&&t.status==="doing";
 const review=t.status==="review"&&(!s.team||t.author!==me);
 const key="ds40:"+me+":"+s.id+":"+index;
 const [draft,write]=useState(()=>{try{return localStorage.getItem(key)}catch{return null}});
 const [text,type]=useState(""),[running,lock]=useState(false),[out,show]=useState("");
 const js=t.language==="javascript",spec=specs[t.spec];
 const source=edit?draft??(t.source||template(js?"frontend":"backend","")):t.source;
 function change(value){
   write(value);show("");
   try{localStorage.setItem(key,value)}catch{show("Черновик не сохранён в браузере.")}
 }
 async function execute(){
  lock(true);show("");
  try{
   if(spec){
    const results=await run(js?"frontend":"backend",source,spec);
    show(results.map((r,i)=>(r.ok?"✓":"✗")+" "+JSON.stringify(spec.tests[i][0])+" → "+r.value+" · ожидается "+JSON.stringify(spec.tests[i][1])).join("\n"));
   }else{
    const result=js?await (await import("../sandbox/browserWorker")).runBrowserWorker("JavaScript",(await import("../sandbox/javascriptWorker.js?raw")).default,{code:source}):await (await import("../sandbox/pythonBrowser")).runBrowserPython(source);
    show(result.stderr||result.stdout||(result.status==="success"?"Нет вывода":"Запуск недоступен"));
   }
  }catch(e){show(e.message||"Не удалось выполнить код")}finally{lock(false)}
 }
 async function send(action){
  if(await act(action,{text,...(action==="submit"?{source}:{})})){
   type("");
   if(action==="submit"){write(null);try{localStorage.removeItem(key)}catch{/* storage disabled */}}
  }
 }
 return <section className="career-card" id="ticket40">
  <small>#{index+1} · {states[t.status]} · {js?"JavaScript":"Python"}</small>
  <h2>{t.name}</h2><p>{t.text}</p>
  <p>{person(s,t.person)} · срок {date(t.due)} {late(t,s.server)&&"· Просрочено"}</p>
  {lead&&["todo","doing"].includes(t.status)&&<details><summary>Исполнитель и дедлайн</summary>
    <div className="career-row"><select aria-label="Исполнитель" value={t.person||""} disabled={busy} onChange={e=>{if(t.status!=="doing"||confirm("Вернуть задачу в очередь и сменить исполнителя?"))act("assign",{person:Number(e.target.value)})}}>
     <option value="" disabled>Назначить</option>{s.people.map(p=><option key={p.id} value={p.id}>{p.username}</option>)}</select>
    <form className="career-row" onSubmit={e=>{e.preventDefault();act("reschedule",{deadline:new Date(e.currentTarget.elements.due.value).toISOString()})}}>
      <input aria-label="Новый срок" name="due" type="datetime-local" required defaultValue={local(t.due)} max={local(s.deadline)}/>
      <button disabled={busy}>Перенести срок</button></form></div></details>}
  {t.status==="todo"&&(mine||!t.person)&&<button className="primary40" disabled={busy} onClick={()=>act("start")}>Взять в работу</button>}
  {t.previous&&<details><summary>Предыдущая сдача · сравнить код</summary><pre>{t.previous}</pre></details>}
  {(edit||source)&&<>
   {edit?<><p>Черновик хранится на этом устройстве. После сдачи код увидит команда. Не вставляй ключи или пароли.</p>
    <CodeInput aria-label="Решение" rows={10} lang={t.language} value={source} disabled={busy||running} onChange={e=>change(e.target.value)} maxLength={8000} spellCheck={false} className="font-mono"/></>:<pre>{source}</pre>}
   <div className="career-row"><button disabled={!source.trim()||running} onClick={execute}>{running?"Запуск…":spec?"▶ Запустить тесты":"▶ Запустить код"}</button>
   <Link to="/sandbox">Парный редактор в Studio</Link></div>
   {out&&<pre role="status">{out}</pre>}
  </>}
  {t.status==="review"&&!review&&<p>Ожидается проверка другим участником команды.</p>}
  {review&&<p>{s.team?"Проверь решение и обоснуй вердикт.":"Самопроверка. Сверь результат с условием и опиши вывод."}</p>}
  {!s.closed&&<><label>Комментарий, описание решения или отзыв<textarea rows={3} value={text} maxLength={1200} onChange={e=>type(e.target.value)}/></label>
    <div className="career-row">
    {edit&&<button className="primary40" disabled={!text.trim()||!source.trim()||busy||running} onClick={()=>send("submit")}>На проверку</button>}
    {review&&<><button className="primary40" disabled={!text.trim()||busy} onClick={()=>send("approve")}>Принять</button>
     <button disabled={!text.trim()||busy} onClick={()=>send("return")}>На доработку</button></>}
    <button disabled={!text.trim()||busy} onClick={()=>send("comment")}>Обсудить</button></div></>}
  <h3>История задачи</h3>
  {!t.events.length&&<p>Здесь появятся изменения и комментарии.</p>}
  {t.events.slice().reverse().map((e,i)=><div key={i} className="office-event">
    <small>{date(e.at)} · {e.actor}</small><b>{actions[e.action]} {e.action==="assign"&&person(s,e.person)}{e.action==="reschedule"&&date(e.due)}</b>
    {e.text&&<p>{e.text}</p>}</div>)}
 </section>
}
