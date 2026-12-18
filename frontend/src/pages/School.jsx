import {useEffect,useState} from "react";
import {Link,Navigate,useSearchParams} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import Events,{Verify,Students} from "./SchoolEvents";
import SchoolTools from "./SchoolTools";
import VoiceRoom from "../components/VoiceRoom";
import "./career.css";
import "./school.css";

function excel(rows){
 const escape=v=>Array.from(String(v)).filter(c=>c.codePointAt(0)>=32||"\n\t\r".includes(c)).join("").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
 const xml='<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Журнал"><Table>'+
 rows.map(row=>"<Row>"+row.map(v=>'<Cell><Data ss:Type="'+(typeof v==="number"?"Number":"String")+'">'+escape(v)+'</Data></Cell>').join("")+"</Row>").join("")+
 "</Table></Worksheet></Workbook>";
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([xml],{type:"application/vnd.ms-excel"}));
 a.download="DeepStep-journal.xml";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function printJournal(event){
 const report=event.currentTarget.closest(".school-report").cloneNode(true);
 report.querySelector(".career-row").remove();
 report.id="school-print";
 document.getElementById(report.id)?.remove();
 document.body.append(report);
 window.addEventListener("afterprint",()=>report.remove(),{once:true});
 window.print();
}
function Journal({data,group}){
 const rows=[["Группа","Ученик","Задание","Оценка","Комментарий"]];
 const index=new Map(data.answers.map(a=>[a.task_id+"/"+a.learner__username,a]));
 for(const task of data.tasks){
  for(const name of task.assigned__username?[task.assigned__username]:data.members){
   const a=index.get(task.id+"/"+name);
   rows.push([group.title,name,task.title,a?.mark??(a?"На проверке":"Не сдано"),a?.feedback||""]);
  }
 }
 return <article className="career-card school-report">
  <h2>Журнал оценок · {group.title}</h2>
  {rows.length===1?<p>Для журнала нужны ученики и задания.</p>:<>
   <div className="career-row"><button onClick={()=>excel(rows)}>Excel XML</button>
    <button onClick={printJournal}>Печать / PDF</button></div>
   <div className="school-table"><table><thead><tr>{rows[0].slice(1).map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{rows.slice(1).map((row,i)=><tr key={i}>{row.slice(1).map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
  </>}
 </article>
}

export default function School(){
 const {user,loading}=useAuth();
 const [params]=useSearchParams();
 const group=params.get("group")||"";
 if(params.get("diploma"))return <Verify key={params.get("diploma")} code={params.get("diploma")}/>;
 if(loading)return null;
 if(!user)return <Navigate to="/login" replace/>;
 return <Desk key={user.username+"/"+group} id={group}/>;
}
function Desk({id}){
 const url=id?"/school/class/"+encodeURIComponent(id)+"/":"/school/";
 const [data,set]=useState(null),[busy,lock]=useState(false),[error,warn]=useState("");
 const [center,filter]=useState("");
 useEffect(()=>{
  let active=true,seq=0;
  if(busy)return;
  async function update(){
   const current=++seq;
   try{
    const d=await api(url);
    if(active&&seq===current)set(d);
   }catch{if(active&&current===seq){set(null);warn("Не удалось открыть кабинет. Проверь доступ к группе.")}}
  }
  update();
  const timer=setInterval(()=>{if(!document.hidden)update()},20000);
  window.addEventListener("focus",update);
  return ()=>{active=false;clearInterval(timer);window.removeEventListener("focus",update)};
 },[url,busy]);
 async function act(action,fields={},form){
  if(busy)return;
  warn("");lock(true);
  try{
   const body={action,...(id?{group:id}:{}),...fields};
   const d=await api(url,{method:"POST",body});
   set(d);form?.reset();
  }catch(e){warn(action==="checkin"?"Отметка не прошла. Отсканируй свежий код.":e.status===404?"Пользователь или работа не найдены.":"Не удалось сохранить. Проверь поля и актуальность работы.")}
  finally{lock(false)}
 }
 function submit(action,extra={}){
  return e=>{e.preventDefault();act(action,{...Object.fromEntries(new FormData(e.currentTarget)),...extra},e.currentTarget)}
 }
 const group=data?.groups.find(g=>g.id===id);
 const teacher=group?.teacher;
 const centers=[...new Set(data?.groups.map(g=>g.center).filter(Boolean))];
 return <section className="career school">
 <header className="career-card" style={group?{borderInlineStart:"5px solid "+({mint:"#76efd0",sky:"#9abfff",gold:"#ffd78d"}[data.accent]||"#9abfff")}:undefined}>
 {group&&<strong>{data.emblem} {group.center||"DeepStep"}</strong>}<h1>{group?.title||"Классы и центры"}</h1>{group&&data.motto&&<p>{data.motto}</p>}
 <div className="career-row">
 {id&&<Link to="/school">← Все классы</Link>}
 <Link to={id?"/groups/"+id:"/groups"}>{id?"Открыть группу":"Создать группу или открыть мои группы"}</Link>
 </div></header>
 {error&&<p role="alert">{error}</p>}
 {!data&&!error&&<p>Загрузка…</p>}
 {data&&!id&&<>
 <article className="career-card"><h2>Мои классы</h2>
 <p>Создатель группы ведёт занятия и журнал. Чтобы объединить классы, укажи одно название центра в каждом из них.</p>
 <div className="career-row"><button aria-pressed={!center} onClick={()=>filter("")}>Все</button>
 {centers.map(c=><button key={c} aria-pressed={center===c} onClick={()=>filter(c)}>{c}</button>)}</div>
 {data.groups.filter(g=>!center||center===g.center).map(g=><Link className="school-class" key={g.id} to={"/school?group="+g.id}>
 <strong>{g.title} →</strong><span>{g.center} · {g.teacher?"Учитель":"Ученик"}</span>{g.lesson&&<strong>В эфире · {g.lesson}</strong>}</Link>)}
 </article>
 <article className="career-card"><h2>Кабинет родителей</h2>
 <p>После подтверждения доступа уведомления об оценках приходят в привязанный Telegram.</p>
 {!data.family.length&&<p>Ученик может пригласить тебя по имени пользователя в своём классе.</p>}
 {data.family.map(f=><div key={f.id}><h3>{f.child} · {f.title}</h3>
 {f.approved?(f.grades.length?f.grades.map((g,i)=><p key={i}>{g.task__title} · {g.mark}/5 · {g.feedback}</p>):<p>Оценок пока нет.</p>):<button disabled={busy} onClick={()=>act("accept",{id:f.id})}>Принять приглашение</button>}
 <button disabled={busy} onClick={()=>act("revoke",{id:f.id})}>{f.approved?"Отключить доступ":"Отклонить"}</button></div>)}</article>
 </>}
 {group&&<>
 <article className="career-card"><h2>{teacher?"Кабинет учителя":"Кабинет ученика"}</h2>
 {teacher&&<><p>Учеников · {data.members.length} · На проверке · {data.answers.filter(a=>!a.mark).length}</p>
 <form key={[group.center,data.accent,data.emblem,data.motto].join()} onSubmit={submit("center")}>
 <label>Эмблема<select name="emblem" defaultValue={data.emblem}>{["✦","☀","☾","♜"].map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Цвет центра<select name="brand_color" defaultValue={data.accent}><option value="sky">Небо</option><option value="mint">Мята</option><option value="gold">Золото</option></select></label>
 <label><input type="checkbox" name="whole_center" value="true" style={{width:"auto"}}/> Применить оформление ко всем моим классам с этим названием центра</label>
 <label>Девиз<input name="motto" maxLength={100} defaultValue={data.motto}/></label><label>Учебный центр<input name="title" defaultValue={group.center} maxLength={100} required/></label><button disabled={busy}>Сохранить центр</button></form></>}
 {group.lesson?<><h3>Урок · {group.lesson}</h3>
 <VoiceRoom kind="group" id={id}/>
 <div className="career-row"><a href={"/groups/"+id+"/board"} target="_blank" rel="noreferrer">Доска ↗</a>
 <a href={"/groups/"+id+"/chat"} target="_blank" rel="noreferrer">Чат ↗</a>
 {teacher&&<button disabled={busy} onClick={()=>act("end")}>Завершить урок</button>}</div></>:teacher&&
 <form onSubmit={submit("start")}><label>Тема урока<input name="title" maxLength={120} required/></label><button disabled={busy}>Начать урок</button></form>}
 </article>
 <SchoolTools data={data} group={group} busy={busy} act={act}/>
 <Events data={data} group={group} act={act} busy={busy} submit={submit}/>
 {teacher?<><Journal data={data} group={group}/>
 <form className="career-card" onSubmit={submit("task")}><h2>Задание или индивидуальная контрольная</h2><Students all members={data.members}/>
 <label>Название<input name="title" maxLength={120} required/></label>
 <label>Условие<textarea name="text" maxLength={2000} required/></label>
 <button disabled={busy}>Выдать задание</button></form></>:
 <article className="career-card"><form onSubmit={submit("invite")}>
 <label>Имя пользователя родителя<input name="username" required maxLength={150}/></label>
 <p>После подтверждения этот аккаунт увидит все твои оценки и комментарии учителя в этом классе. Проверь имя перед отправкой.</p>
 <button disabled={busy}>Пригласить родителя</button></form>
 {data.guardians.map(g=><div className="career-row" key={g.id}>{g.guardian__username} · {g.approved?"Подключён":"Приглашён"}
 <button disabled={busy} onClick={()=>act("revoke",{id:g.id})}>Отозвать доступ</button></div>)}</article>}
 {data.tasks.map(task=>{
 const answers=data.answers.filter(a=>a.task_id===task.id);
 return <article className="career-card" key={task.id}><h3>{task.title}</h3>{task.assigned__username&&<strong>Индивидуальная контрольная · {task.assigned__username}</strong>}<p>{task.instructions}</p>
 {teacher&&<p>Сдали · {answers.length} из {task.assigned__username?1:data.members.length}</p>}
 {answers.map(a=><div key={a.id}><strong>{a.learner__username}</strong><p>{a.text}</p>
 {a.mark?<p>Оценка · {a.mark}/5 · {a.feedback}</p>:<p>На проверке</p>}
 {teacher&&<form key={a.revision} onSubmit={submit("review",{id:a.id,revision:a.revision})}>
 <label>Оценка от 1 до 5<input type="number" min="1" max="5" required name="mark" defaultValue={a.mark||""}/></label>
 <label>Комментарий<textarea name="feedback" defaultValue={a.feedback} maxLength={1200}/></label><button disabled={busy}>Сохранить оценку</button></form>}</div>)}
 {!teacher&&!answers[0]?.mark&&<form key={answers[0]?.revision} onSubmit={submit("submit",{id:task.id})}><label>Мой ответ<textarea name="text" defaultValue={answers[0]?.text} maxLength={5000} required/></label>
 <button disabled={busy}>{answers.length?"Изменить ответ":"Сдать работу"}</button></form>}</article>
 })}
 </>}
 </section>;
}
