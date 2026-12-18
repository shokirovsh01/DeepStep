import {Hull} from "./Hull";
import {titles} from "./shipTitles";
import {useEffect,useState} from "react";
import {Link,Navigate} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import "./league.css";

import CodeContest from "./CodeContest";
function Arena(){
 const [data,set]=useState(null);
 const [busy,wait]=useState(false);
 const [notice,say]=useState("");
 const [tab,show]=useState("study");
 const [revision,reload]=useState(0);
 useEffect(()=>{
   if(busy)return;
   const controller=new AbortController();
   let loading=false;
   async function refresh(){
     if(document.hidden||loading)return;
     loading=true;
     try{
       const next=await api("/league/",{signal:controller.signal});
       if(!controller.signal.aborted)set(next);
     }catch{
       if(!controller.signal.aborted)say("Не удалось обновить результаты.");
     }finally{loading=false}
   }
   refresh();
   const id=setInterval(refresh,30000);
   document.addEventListener("visibilitychange",refresh);
   return ()=>{controller.abort();clearInterval(id);document.removeEventListener("visibilitychange",refresh)};
 },[busy,revision]);
 async function act(action){
   if(busy)return;
   wait(true);say("");
   try{
     const result=await api("/league/",{method:"POST",body:{action}});
     set(result);
     say(action==="join"?"Ты в лиге!":"Награда получена. Баланс доступен на планете.");
   }catch{say("Проверь актуальный прогресс и попробуй ещё раз.")}
   finally{wait(false)}
 }
 function prize(id){
   const r=data.rewards[id];
   const unit=id==="mirage"?"предм.":"XP";
   return <div className="prize" key={id}>
     <strong>{r.progress} / {r.goal} {unit}</strong>
     <progress aria-label={"Цель "+r.goal+" "+unit} value={r.progress} max={r.goal}/>
     <button disabled={!r.ready||r.claimed||busy} onClick={()=>act(id)}>
       {r.claimed?"✓ Получено":(r.ready?"Забрать ":"")+r.amount+" ✦"}
     </button>
   </div>;
 }
 const chess=tab==="chess";
 return <main className="league">
   <header>
     <Link to="/galaxy/community">← Сообщество</Link>
     <h1>Звёздная лига</h1>
     <p>Соревнуйся с другими игроками и зарабатывай монеты для своей планеты.</p>
     <Link to="/orbit">Моя планета ↗</Link> · <Link to="/league/cup">🏆 Кубок месяца и матчи 5 на 5 →</Link>
   </header>
   <CodeContest/>
   <div role="status">{notice}</div>
   {!data&&<button onClick={()=>reload(n=>n+1)}>Обновить результаты</button>}
   {data&&<>
     <section>
       <h2>Награды за опыт · {data.season} XP</h2>
       <p>Опыт за тесты и задания дня с начала месяца. Забери награды до первого числа по Душанбе.</p>
       <p><Link to="/orbit#season">Сезонный пропуск · корабли и миссии →</Link></p>
       <div className="tiers">{Object.keys(data.rewards).filter(k=>Number(k)>0).map(prize)}</div>
       <Link to="/challenges">Перейти к заданиям →</Link>
     </section>
     {data.rewards.mirage&&<div className="raids weekly-raids">
       {["mirage","atlas"].map(id=>{
         const solo=id==="mirage",r=data.rewards[id];
         const title=solo?"Хранитель туманности":"Титан орбиты";
         return <section key={id} data-raid={id}>
           <small>{solo?"СОЛО":"КЛАН"} · ДО ПОНЕДЕЛЬНИКА</small>
           <svg className="raid-art" viewBox="0 0 220 120" aria-hidden="true">
             <ellipse cx="110" cy="60" rx="97" ry="28" fill="none" stroke="currentColor" strokeDasharray="2 5" transform="rotate(-15 110 60)"/>
             <g fill="currentColor">
               {solo?<path d="M110 4 137 36 192 16 164 64 133 80 110 116 87 80 56 64 28 16 83 36Z"/>:
                 <path d="M110 9 144 23 172 6 196 55 152 89 129 90 110 113 91 90 68 89 24 55 48 6 76 23Z"/>}
               <path fill="#101532" d={solo?"M43 31 94 51 110 18 126 51 177 31 136 69 110 101 84 69Z":"M51 22 83 38 110 19 137 38 169 22 160 61 125 81 110 99 95 81 60 61Z"}/>
               <path d="M70 48 101 57 96 67 80 61ZM150 48 119 57 124 67 140 61Z"/>
               <path fill="#fff" d="M110 38 116 51 110 61 104 51Z"/>
             </g>
           </svg>
           <h2>{title}</h2>
           <p>{solo?"Заработай XP в тестах по четырём разным предметам за неделю.":"Наберите 90 XP за неделю. Минимум трое участников должны набрать по 10 XP. Для награды нужны твои 10 XP."}</p>
           {!solo&&r&&<p>Участники с 10 XP · {data.contributors}/3<br/>Твой вклад · {data.contribution} XP</p>}
           <div className="raid-loot">
             <svg viewBox="0 0 80 60" width="74" aria-hidden="true"><Hull model={id}/></svg>
             <span>Корабль «{titles[id]}»<br/><small>{r?.owned?"В ангаре · монеты каждую неделю":"За первую победу"}</small></span>
           </div>
           {r?prize(id):<p>{data.joined?"Вступи в лигу с кланом на следующей неделе.":"Вступи в клан, затем в лигу."}</p>}
           <Link to={r?.claimed?"/orbit":!r?"/clans":"/challenges"}>{r?.claimed?"В ангар →":!r?"Найти клан →":"К тестам →"}</Link>
         </section>;
       })}
     </div>}
     <div className="raids">
       <section>
         <svg className="guardian" viewBox="0 0 100 90" aria-hidden="true">
           <path fill="#a8528e" d="M3 4L37 26H63L97 4 83 48 50 86 17 48Z"/>
           <path fill="#f59db7" d="M3 4L40 40 50 15 60 40 97 4 69 52 50 78 31 52Z"/>
           <path fill="#31183e" d="M19 32L50 47 81 32 64 64 50 75 36 64Z"/>
           <path fill="#ffdc93" d="M30 44L47 51 42 56ZM70 44L53 51 58 56Z"/>
         </svg>
         <h2>Страж затмения</h2>
         <p>Каждый XP за тесты сегодня снимает единицу здоровья. В полночь страж возвращается.</p>
         {prize("boss")}
         <Link to="/daily">Задание дня →</Link>
       </section>
       <section>
         <h2>Марафон · {data.team||"Кланы"}</h2>
         <p>Наберите 60 XP в тестах за неделю. Награду получат те, кто внёс вклад, если участвовали хотя бы двое.</p>
         {data.team?prize("team"):<p>{data.joined?"Ты вступил без команды. Присоединиться с кланом можно на следующей неделе.":"Сначала вступи в клан, затем в лигу. Команда закрепляется на неделю."}</p>}
         <Link to="/clans">Кланы →</Link>
       </section>
     </div>
     <section>
       <h2>Турнир недели · {data.count} уч.</h2>
       <p>С {data.week} до следующего понедельника по Душанбе. В зачёт идут все результаты недели. При вступлении твой логин и очки появятся в таблицах.</p>
       {!data.joined&&<button disabled={busy} onClick={()=>act("join")}>Вступить в лигу</button>}
       <nav>{["study","chess"].map(k=><button key={k} aria-pressed={k===tab} onClick={()=>show(k)}>{k==="study"?"Тесты":"♞ Шахматы"}</button>)}</nav>
       <p>{chess?"Одна победа за каждого уникального соперника в онлайн-партиях.":"Сумма XP за тесты и задания дня."} Топ-20 и твоё место.</p>
       {data[tab].map(r=><div className="league-row" key={r.name} data-mine={r.mine}>
         <span>#{r.rank}</span><Link to={"/profiles/"+encodeURIComponent(r.name)}>{r.name}</Link>
         <strong>{r.points} {chess?"♞":"XP"}</strong>
       </div>)}
       {!data.count&&<p>Стань первым участником недели.</p>}
       <Link to={chess?"/games/chess/online":"/challenges"}>{chess?"Играть онлайн":"Пройти тест"} →</Link>
     </section>
   </>}
 </main>;
}

export default function League(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Arena key={user.username}/>:<Navigate to="/login" replace/>;
}
