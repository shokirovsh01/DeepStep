import {useEffect,useRef,useState} from "react";
import {Link,Navigate,useSearchParams} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import {usePair} from "../components/usePair";
import "./expeditions.css";

const descriptions=["Восстановите связь с полярной станцией.","Проведите груз через астероидное поле.","Поймайте сигнал с края звёздной системы."];
const phases=["Запуск двигателей","Коррекция курса","Расшифровка сигнала","Посадка"];
const endpoint="/voyages/";
function coord(i){return "ABCDE"[i%5]+(Math.floor(i/5)+1)}
function move([x,y]){
 return [(x>0?"→":"←").repeat(Math.abs(x)),(y>0?"↓":"↑").repeat(Math.abs(y))].join("")||"•";
}

export default function Expeditions(){
 const {user,loading}=useAuth();
 const [params]=useSearchParams();
 const room=params.get("room")||"";
 if(loading)return null;
 if(!user)return <Navigate to="/login" state={{next:"/expeditions"}} replace/>;
 return <Mission key={user.username+":"+room} room={room}/>;
}

function Mission({room}){
 const [lobby,setLobby]=useState(null),[data,set]=useState(null),[msg,say]=useState("");
 const [busy,lock]=useState(false),[answer,type]=useState("");
 const refresh=useRef(null);
 const friend=lobby?.crew.find(f=>String(f.room)===room);
 const {live}=usePair(room,!!friend,"voyage",refresh);
 function update(next){set(old=>old&&old.version>next.version?old:next)}
 useEffect(()=>{
  const controller=new AbortController();
  const options={signal:controller.signal};
  async function sync(){
   try{
    if(!room||!friend)setLobby(await api(endpoint,options));
    if(room&&friend)update(await api(endpoint+"?room="+encodeURIComponent(room),options));
   }catch(e){
    if(controller.signal.aborted)return;
    if([403,404].includes(e.status)){set(null);setLobby(null)}
    say("Не удалось открыть маршрут. Проверь соединение и список друзей.");
   }
  }
  refresh.current=sync;sync();
  const timer=setInterval(()=>{if(!document.hidden)sync()},live?12000:3500);
  return ()=>{clearInterval(timer);controller.abort();refresh.current=null};
 },[room,friend,live]);
 const s=data?.state||{},status=s.status;
 const ready=s.ready?.includes(data?.me);
 const peerReady=s.ready?.some(id=>id!==data?.me);
 async function act(action,extra={}){
  if(busy)return;
  lock(true);say("");
  try{
   const next=await api(endpoint,{method:"POST",body:{room,version:data.version,action,...extra}});
   update(next);type("");
   if(action==="answer"&&next.state.shield<s.shield)say("Промах · потеряна единица щита.");
   if(next.state.status==="won")setLobby(await api(endpoint));
  }catch(e){say(e.message);refresh.current?.()}
  finally{lock(false)}
 }
 const p=s.puzzle;
 const routes=lobby?.routes||[];
 return <main className="voy42" data-route={s.route??0}>
   <nav><Link to={room?"/expeditions":"/friends"}>← {room?"Экипажи":"Друзья"}</Link>
    <Link to="/orbit">Моя планета ↗</Link>{friend&&<Link to={"/friends/"+room}>Чат и голос ↗</Link>}</nav>
   <header>
    <small>DEEPSTEP　 /　 ЭКИПАЖ 02</small>
    <h1>{routes[s.route]?.[0]||"Космические экспедиции"}</h1>
    <p>{friend?"Ты и "+friend.name+" · "+(live?"связь установлена":"периодическая синхронизация"):"Собери экипаж из двух друзей. Один прокладывает курс, второй управляет кораблём. На каждом этапе вы меняетесь ролями."}</p>
    <div className="v-space" aria-hidden="true"><div className="v-world"/><div className="v-trail"/>
     <svg viewBox="0 0 80 50" style={{left:(8+(s.stage||0)*20)+"%"}}><path fill="#63e9ff" d="M26 18L0 25L26 32Z"/><path fill="#ecfaff" d="M18 14L34 17L25 2L40 6L58 18L78 25L58 32L40 44L25 48L34 33L18 36L24 25Z"/><path fill="#4768ba" d="M26 25L57 21L66 25L57 29Z"/></svg>
    </div>
   </header>
   {msg&&<p role="alert">{msg}</p>}
   {!lobby?<p>Подключение…</p>:!friend?<><h2>Выбери напарника</h2>
     {room&&<p>Эта экспедиция недоступна.</p>}
     <div className="v-cards">{lobby.crew.map(f=><Link key={f.room} to={"/expeditions?room="+f.room}>
       <strong>{f.name}</strong><span>{f.status==="pending"?(f.incoming?"Принять приглашение":"Ждём ответа"):f.status==="active"?"Продолжить полёт":"Выбрать маршрут"} →</span>
     </Link>)}</div>
     <Link to="/friends">＋ Добавить друга</Link>
     <h2>Коллекция открытий</h2>
     <div className="v-cards">{routes.map(([name,reward],i)=><article key={name} data-route={i}><i/>{name}<small>{lobby.earned.includes(i)?"✓ Открыто":"Награда · "+reward+" ✦"}</small></article>)}</div>
   </>:!data?<p>Загрузка экипажа…</p>:<>
    {status==="pending"&&<section><h2>{s.captain===data.me?"Приглашение отправлено":friend.name+" приглашает в полёт"}</h2>
      <p>{descriptions[s.route]} Три этапа, общий щит и по одной задаче каждому на каждом этапе.</p>
      {s.captain!==data.me&&<button className="v-go" disabled={busy} onClick={()=>act("accept")}>Вылететь вместе</button>}
      <button disabled={busy} onClick={()=>act("cancel")}>{s.captain===data.me?"Отменить приглашение":"Отклонить"}</button></section>}
    {status==="active"&&<section>
     <div className="v-row"><small>ЭТАП 0{s.stage+1} / 03</small><b>Щит {"◆".repeat(s.shield)}{"◇".repeat(3-s.shield)}</b></div>
     <h2>{phases[s.stage]}</h2>
     <p>{friend.name} · {peerReady?"готово ✓":"выполняет задание"}</p>
     {ready?<div role="status">✓ Твоя задача выполнена. Ждём напарника. Можно выйти и продолжить позже.</div>:
      p?.role==="pilot"?<div className="v-pilot">
       <div><h3>Пилот · выбери конечный сектор</h3><p>Старт в {coord(p.origin)}. Стрелка перемещает на одну клетку, точка означает остановку. За краем карты продолжай с противоположной стороны.</p>
       <strong>{p.moves.map(move).join("　")}</strong></div>
       <div className="v-grid">{Array.from({length:25},(_,i)=><button key={i} disabled={busy} data-home={p.origin===i} onClick={()=>act("answer",{answer:i})}>{coord(i)}</button>)}</div>
      </div>:<form onSubmit={e=>{e.preventDefault();act("answer",{answer:Number(answer)})}}>
       <h3>Инженер · настрой систему</h3><p>{p?.task}</p>
       <input aria-label="Ответ" placeholder="Введи число" required inputMode="numeric" pattern="[0-9]{1,4}" value={answer} onChange={e=>type(e.target.value)}/>
       <button className="v-go" disabled={busy}>Передать ответ</button>
      </form>}
     <button disabled={busy} onClick={()=>{if(confirm("Прервать экспедицию для обоих участников?"))act("cancel")}}>Прервать полёт</button>
    </section>}
    {status==="won"&&<section><h2>Посадка выполнена ✦</h2><p>Оба участника прошли все три этапа. {s.paid[data.me]?"На твою планету начислено "+s.paid[data.me]+" ✦.":"Награда за этот маршрут уже получена."}</p></section>}
    {status==="failed"&&<section><h2>Щит разряжен</h2>Пройдено этапов · {s.stage} / 3. Можно начать заново.</section>}
    {!["active","pending"].includes(status)&&<>
     <h2>Куда летим?</h2><p>За первое прохождение каждого маршрута начисляются кредиты. Повторные полёты доступны без ограничений.</p>
     <div className="v-cards">{routes.map(([name,reward],i)=><button data-route={i} key={i} disabled={busy} onClick={()=>act("invite",{route:i})}>
       <i/><strong>{name}</strong><span>{descriptions[i]}</span><small>{lobby.earned.includes(i)?"✓ Пройдено":reward+" ✦"} · Пригласить →</small>
     </button>)}</div></>}
    {!!data.history.length&&<details><summary>Бортовой журнал · {data.history.length}</summary>{data.history.map(h=><p key={h.at}>{new Date(h.at).toLocaleString()} · {routes[h.route][0]} · {h.status==="won"?"Посадка":"Щит разряжен"} · {h.stage}/3 · +{h.paid[String(data.me)]||0} ✦</p>)}</details>}
   </>}
 </main>
}
