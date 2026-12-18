import {useEffect,useState} from "react";
import {Link,Navigate} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import "./league.css";
import "./cup21.css";

const path="/league/championship/";
const labels={school:"Школы",city:"Города",region:"Регионы"};
function Board({rows}){
 return rows.length?<ol>{rows.map((r,i)=><li key={i}>
 <strong>{r.name} {r.title&&"✦ "+r.title}</strong>
 <small>{[r.month,r.division].filter(Boolean).join(" · ")}</small>
 <b>{r.points} очк.</b></li>)}</ol>:<p>Результатов пока нет.</p>;
}
function Match({match}){
 const {teams,side,number}=match;
 const totals=teams.map(team=>team.reduce((sum,p)=>sum+(p.mark??0),0));
 const remaining=10-teams.flat().length;
 const missing=teams.flat().filter(p=>p.mark===null).length;
 return <><h2>Матч №{number} · {totals.join(" ∶ ")}</h2>
 <p>{remaining?"Ждём ещё игроков · "+remaining:missing?"Осталось сдать экзамен · "+missing:totals[0]===totals[1]?"Ничья":totals[side]>totals[1-side]?"Победа твоей команды!":"Победа соперника"}</p>
 <div className="raids">{teams.map((team,i)=><div className="prize" key={i}>
 <b>{i?"Орион":"Вега"} {i===side&&"· твоя команда"}</b>
 {team.map(p=><span key={p.name}>{p.name} · {p.mark??"ожидание"}</span>)}</div>)}</div></>;
}
function Cup(){
 const [data,set]=useState(null),[busy,lock]=useState(false),[notice,say]=useState("");
 const [tab,pick]=useState("leaders"),[revision,reload]=useState(0);
 useEffect(()=>{
  const c=new AbortController();
  if(busy)return;
  api(path,{signal:c.signal}).then(d=>{if(!c.signal.aborted)set(d)}).catch(()=>{if(!c.signal.aborted)say("Не удалось загрузить таблицу.")});
  return ()=>c.abort();
 },[busy,revision]);
 async function act(action,extra={}){
  if(busy)return;
  lock(true);say("");
  try{
   const result=await api(path,{method:"POST",body:{month:data.month,action,...extra}});
   set(result);say(action==="exam"?"Экзамен завершён · "+result.history[0].exam+" / 10":"Запись подтверждена");
  }catch(e){say(e.status===409?"Запись уже существует или месяц сменился. Проверь результаты.":"Не удалось подтвердить действие. Проверь подключение.")}
  finally{lock(false)}
 }
 const me=data?.joined?data.history[0]:null;
 return <main className="league cup21">
 <header><Link to="/league">← Звёздная лига</Link>
 <h1>Кубок DeepStep</h1>
 <p>Каждый месяц по времени Душанбе. За месяц учитываем весь XP из тестов и 10 очков за каждый правильный ответ на экзамене.</p>
 <button disabled={busy} onClick={()=>{say("");reload(v=>v+1)}}>Обновить результаты</button>
 <div role="status">{notice}</div></header>
 {data&&<>
 <section><h2>Сезон · {data.month.slice(0,7)}</h2>
 {!me?<form onSubmit={e=>{e.preventDefault();act("join",Object.fromEntries(new FormData(e.currentTarget)))}}>
 <p>Логин и результат попадут в общий рейтинг. Для командного зачёта можно указать школу, город и регион. Названия видны в таблицах. Поля необязательные, данные со слов участников фиксируются на месяц.</p>
 <div className="tiers">{["Школа и город","Город","Регион"].map((s,i)=><input key={s} placeholder={s} aria-label={s} name={Object.keys(labels)[i]} maxLength={i?60:80}/>)}</div>
 <button disabled={busy}>Участвовать в чемпионате</button></form>:<>
 <div className="tiers">{[["Очки",me.points],["Дивизион",me.division],["Экзамен",(me.exam??"—")+" / 10"],["Следующий дивизион",data.nextDivision]].map(([k,v])=><div className="prize" key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
 <p>8–10 верных ответов дают повышение, 5–7 сохраняют дивизион. При результате ниже 5 или пропуске экзамена дивизион снижается. Изменение вступает в силу при следующей регистрации.</p>
 </>}</section>
 {me&&<section>
 {data.match?<Match match={data.match}/>:<><h2>Командная гонка · 5 на 5</h2>
 <p>Запишись до сдачи экзамена. Участники по очереди попадают в две команды. Победит команда с большей суммой правильных ответов после сдачи всеми десятью игроками.</p>
 {me.exam===null?<button disabled={busy} onClick={()=>act("queue")}>Записаться на матч</button>:<small>Следующая запись откроется в новом сезоне.</small>}</>}
 {data.exam.length>0&&<details key={data.month}><summary>Экзамен сезона · 10 заданий</summary>
 <p>Одна попытка за месяц. После отправки изменить ответы или записаться в матч уже нельзя.</p>
 <form onSubmit={e=>{e.preventDefault();act("exam",{answers:Array.from(new FormData(e.currentTarget).values(),Number)})}}>
 {data.exam.map((q,i)=><label key={i}>{i+1}. {q}<input type="number" min="0" max="9999" name={"q"+i} required/></label>)}
 <button disabled={busy}>Сдать экзамен</button></form></details>}
 </section>}
 <section><h2>Результаты</h2>
 <nav>{Object.entries({leaders:"Чемпионат",...labels,records:"Рекорды",hall:"Зал славы",history:"Медали"}).map(([k,label])=><button key={k} aria-pressed={tab===k} onClick={()=>pick(k)}>{label}</button>)}</nav>
 {tab==="history"?<>
 <p>Медали за 100 XP, 5, 8 и 10 ответов. За 10 из 10 присваивается титул «Безошибочный», а с 300 XP — «Магистр орбиты».</p>
 {data.history.map(h=><div className="prize" key={h.month}><strong>{h.month} · {h.division} · {h.title}</strong><span>{h.medals.join(" ✦ ")||"Медалей пока нет"}</span></div>)}</>:<>
 <p>{tab==="hall"?"Победители завершённых месяцев, включая ничьи.":tab==="records"?"20 лучших месячных результатов чемпионата за всё время.":labels[tab]?"Топ-20 по сумме очков участников с одинаковым названием.":"Топ-20 участников текущего месяца."}</p>
 <Board rows={data.groups[tab]||data[tab]}/></>}
 </section></>}
 </main>;
}
export default function Championship(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Cup key={user.username}/>:<Navigate to="/login" replace/>;
}
