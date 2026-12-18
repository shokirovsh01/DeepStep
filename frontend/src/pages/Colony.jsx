import {useEffect,useState} from "react";
import {api} from "../api/client";
import "./colony.css";

const url="/clans/colony/";
const chapters=[
 ["Спуск","Сигнал с поверхности едва слышен. Постройте антенну, чтобы найти источник.","Антенна"],
 ["Подо льдом","Антенна обнаружила капсулу. Нужен купол для разморозки экипажа.","Биокупол"],
 ["Домой","Экипаж спасён. Зажгите маяк, чтобы за ним прилетел корабль.","Маяк"],
 ["Спасение","Корабль забрал экипаж. Колония продолжает принимать экспедиции до конца сезона."]
];

export default function Colony({id}){
 const [state,set]=useState(null),[rev,refresh]=useState(0),[busy,lock]=useState(false),[msg,say]=useState("");
 useEffect(()=>{
   const abort=new AbortController();
   api(url,{signal:abort.signal}).then(d=>{
     if(!abort.signal.aborted&&d.clan===id)set(d);
   }).catch(()=>{if(!abort.signal.aborted)say("Не удалось загрузить планету.")});
   return ()=>abort.abort();
 },[rev,id]);
 async function send(slot,answer){
   if(busy)return;
   lock(true);
   try{
     await api(url,{method:"POST",body:{slot,answer,day:state.day,clan:id}});
     say(slot<3?"Экспедиция завершена. +10 руды и +10 очков":"Объект построен. +25 очков");
   }catch(e){
     say(e.status===422?"Проверь расчёт и попробуй ещё раз.":"Проверь актуальное состояние колонии.");
   }finally{lock(false);refresh(v=>v+1)}
 }
 const level=state?.level??0;
 const [title,text,building]=chapters[level];
 const slot=state?.tasks.findIndex((_,i)=>!state.done.includes(i));
 return <div className="colony16">
 <div className="sky16">
 <svg viewBox="0 0 360 120" aria-hidden="true">
 <circle cx="265" cy="65" r="54" fill="#a0dfff" opacity=".35"/>
 <path d="M0 100L65 48 122 94 170 67 224 92 305 53 360 86V120H0" fill="#535a94"/>
 <path d="M0 111Q170 78 360 110V120H0" fill="#151833"/>
 {level>0&&<path d="M85 100V53M60 36Q60 81 107 48L60 36M83 42L91 28" fill="#6697cc" stroke="#aeefff" strokeWidth="4"/>}
 {level>1&&<path d="M136 98a44 44 0 0 1 88 0zM180 54V98M145 73H215" stroke="#8bffe7" strokeWidth="3" fill="#268d98"/>}
 {level>2&&<><path d="M277 103L287 33 297 103Z" fill="#ffd193"/><circle cx="287" cy="33" r="7" fill="#ffedac"/></>}
 </svg>
 <strong>Планета клана · {state?.score??0} очков</strong>
 </div>
 <button disabled={busy} onClick={()=>refresh(v=>v+1)}>Обновить планету</button>
 <div role="status">{msg}</div>
 {state&&<>
 <small>Сезон до {state.end.split("-").reverse().join(".")} включительно · UTC</small>
 <h3>{level<3?"Глава "+(level+1)+" · ":""}{title}</h3>
 <p>{text}</p>
 <b>Общая руда · {state.ore} ◆</b>
 {building&&<button disabled={busy||state.ore<10} onClick={()=>send(level+3)}>Строить · {building} −10 ◆</button>}
 <h3>Мои экспедиции · {state.done.length} / 3</h3>
 {slot>=0?<form key={state.day+":"+slot} onSubmit={e=>{e.preventDefault();send(slot,e.currentTarget.elements.answer.value.trim())}}>
 <label>{state.tasks[slot]}<input name="answer" inputMode="numeric" required maxLength={5} placeholder="Ответ"/></label>
 <button disabled={busy}>Отправить зонд · +10 ◆</button></form>:<p>Следующий вылет в 00:00 UTC.</p>}
 <small>Каждый понедельник начинается новая колония. За вылет клан получает 10 очков, за строительство — 25.</small>
 {[state.leaders,state.previous].map((rows,i)=><details key={i}><summary>{i?"Итоги прошлой недели":"Гонка кланов"} · Топ 10</summary>
 {rows.length?rows.map((r,k)=><p key={r.clan_id}>{k+1}. {r.clan__title} · {r.score}</p>):"Нет результатов"}</details>)}
 </>}
 </div>;
}
