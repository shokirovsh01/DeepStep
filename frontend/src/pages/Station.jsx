import {useEffect,useState,useRef} from "react";
import {Link,Navigate} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import "./station.css";

const decks={bridge:"Мостик",hangar:"Ангар",market:"Биржа"};
const themes={aurora:"Сияние",sunset:"Закат",ion:"Ион"};
const signals={hello:"Привет!",trade:"Давай обменяемся",flight:"В полёт?"};
const names={ore:"Руда",ice:"Лёд",gem:"Кристалл",fuel:"Топливо",alloy:"Сплав",core:"Ядро"};
const models={scout:"Разведчик",atlas:"Атлас",comet:"Комета"};
const price=o=>Object.entries(o).map(([k,v])=>names[k]+" × "+v).join(" · ");
const endpoint="/universe/station/";
const economy="/orbit/?economy=1";

export default function Station(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Dock key={user.id}/>:<Navigate to="/login" state={{next:"/universe/station"}}/>;
}

function Dock(){
 const [deck,go]=useState("bridge"),[signal,say]=useState(""),[theme,paint]=useState(null);
 const [s,set]=useState(null),[e,stock]=useState(null),[error,warn]=useState(""),[busy,lock]=useState(false);
 const [friend,choose]=useState(""),[message,notice]=useState("");
 const version=useRef(0);
 useEffect(()=>{
  let live=true,pending=false;
  async function pulse(){
   if(!live||pending||document.hidden)return;
   pending=true;
   try{
    const data=await api(endpoint,{method:"POST",body:{deck,signal,theme}});
    if(!live)return;
    set(data);
    if(!data.flying){
     const v=version.current;
     const result=await api(economy);
     if(live&&v===version.current)stock(result);
    }
    if(live)warn("");
   }catch(err){if(live)warn(err.message||"Нет связи со станцией")}
   finally{pending=false}
  }
  pulse();
  const id=setInterval(pulse,9000);
  document.addEventListener("visibilitychange",pulse);
  return ()=>{live=false;clearInterval(id);document.removeEventListener("visibilitychange",pulse)};
 },[deck,signal,theme]);
 async function act(body){
  if(busy)return;
  lock(true);notice("");version.current++;
  try{
   const result=await api(economy,{method:"POST",body:{...body,action:"economy",revision:e.revision}});
   version.current++;stock(result);notice("Готово · склад обновлён");
  }catch(err){notice(err.message||"Проверь запасы и повтори")}
  finally{lock(false)}
 }
 const active=theme||s?.theme||"aurora";
 return <main className="dock52" data-theme52={active}>
 <nav><Link to="/universe/map" onClick={()=>api(endpoint,{method:"POST",body:{deck:"exit"}}).catch(()=>{})}>← Карта вселенной</Link><Link to="/astronomy">Астрономия</Link><Link to="/astronomy#dig">Раскопки</Link><Link to="/universe/farm">Теплицы</Link><Link to="/universe/fishing">Рыбалка</Link><Link to="/universe/pets">Питомцы</Link><Link to="/orbit/economy">Склад и производство ↗</Link></nav>
 {error&&<p role="alert">{error}</p>}
 {!s?<p>Устанавливаем связь…</p>:s.flying?<h2>Ты в полёте. Вернись на карту и пристыкуйся после прибытия.</h2>:<>
 <header data-deck={deck}>
 <div className="view52" aria-hidden="true"><i/><b/><em/></div>
 <div><small>ОРБИТАЛЬНАЯ СТАНЦИЯ　/　0{s.sector+1}</small><h1>{s.name}</h1>
 <p>{decks[deck]} · Друзей на станции — {s.people.length}</p></div>
 </header>
 <nav>{Object.entries(decks).map(([k,v])=><button key={k} data-deck={k} aria-pressed={deck===k} onClick={()=>{go(k);notice("")}}>{v}</button>)}</nav>
 <div className="space52">
 <section>
 {message&&<p role="status">{message}</p>}
 {deck==="bridge"?<>
 <h2>Освещение станции</h2>
 <nav>{Object.entries(themes).map(([k,v])=><button key={k} aria-pressed={active===k} onClick={()=>paint(k)}>{v}</button>)}</nav>
 <p>Выбери подсветку интерьера. Друзья увидят твой цвет рядом с именем.</p>
 <h3>Встреча на орбите</h3>
 <p>Пригласи друга прилететь в систему «{s.name}» и открыть станцию на карте. Вы увидите друг друга в списке экипажа.</p>
 <button onClick={async()=>{try{await navigator.clipboard.writeText("Встречаемся на станции «"+s.name+"»! Перелети в эту систему и открой станцию. "+location.origin+"/universe/map");notice("Приглашение скопировано")}catch{notice("Поделись ссылкой на карту и названием системы")}}}>Скопировать приглашение</button>
 </>:e?<>
 <p>{price(e.free)}</p>
 {deck==="hangar"?Object.entries(e.fleet.hulls).map(([k,h])=>{
  const ship=e.fleet.ships[k],away=ship?.trip||ship?.deployed>e.fleet.now;
  return <article key={k}><h3>{models[k]} · {h.capacity} мест</h3>
  <p>{ship?"Двигатель "+ship.engine+" · "+(ship.trip?"В рейсе":away?"На боевой службе":"В ангаре"):price(h.cost)}</p>
  {!ship?<button disabled={busy} onClick={()=>act({op:"build",model:k})}>Построить</button>:!away&&ship.engine<4&&<button disabled={busy} onClick={()=>act({op:"engine",model:k})}>Улучшить · Ядро × {ship.engine}</button>}</article>
 }):<Market e={e} friend={friend} choose={choose} act={act} busy={busy}/>}
 </>:<p>Подключаем склад…</p>}
 </section>
 <aside><h2>Экипаж</h2>
 <p>Ты виден друзьям в этой системе. Обновление каждые 9 секунд.</p>
 <select aria-label="Сигнал друзьям" value={signal} onChange={ev=>say(ev.target.value)}><option value="">Без сигнала</option>{Object.entries(signals).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
 {s.people.map(p=><article data-peer={p.room} data-theme52={p.theme} key={p.room}><strong>● {p.name}</strong><p>{decks[p.deck]}　{signals[p.signal]}</p>
 <button onClick={()=>go(p.deck)}>К другу</button> <button onClick={()=>{choose(p.room);go("market")}}>Обмен</button></article>)}
 {!s.people.length&&<p>Пока ты здесь один. <Link to="/friends">Мои друзья →</Link></p>}
 </aside></div></>}
 </main>
}

function Market({e,friend,choose,act,busy}){
 const room=e.peers[friend]?friend:Object.keys(e.peers)[0];
 return <><h2>Обмен с друзьями</h2>
 {!room?<Link to="/friends">Добавить друга →</Link>:<form onSubmit={event=>{
 event.preventDefault();
 const fields=Object.fromEntries(new FormData(event.currentTarget));
 act({...fields,op:"offer",room,qty:+fields.qty,price:+fields.price})
 }}>
 <select aria-label="Получатель" value={room} onChange={ev=>choose(ev.target.value)}>{Object.entries(e.peers).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>
 {["give","want"].map((key,i)=><label key={key}>{i?"Получить":"Отдать"}
 <select name={key} defaultValue={i?"ice":"ore"}>{Object.entries(names).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>
 <input aria-label={i?"Сколько получить":"Сколько отдать"} type="number" required min="1" max="9999" defaultValue="1" name={i?"price":"qty"}/></label>)}
 <button disabled={busy||!!e.offers[room]}>Предложить обмен</button>
 <p>Товар резервируется на 24 часа. Друг может ответить с любой станции.</p></form>}
 {[true,false].map(sent=>Object.entries(sent?e.offers:e.incoming).map(([id,o])=><article key={id}>
 <strong>{sent?"Для":"От"} {e.peers[id]}</strong><p>{names[o.give]} × {o.qty} → {names[o.want]} × {o.price}</p>
 {!sent&&<button disabled={busy} onClick={()=>act({op:"accept",room:id,id:o.id})}>Принять</button>} <button disabled={busy} onClick={()=>act({op:sent?"cancel":"decline",room:id,id:o.id})}>{sent?"Отменить":"Отклонить"}</button></article>))}
 </>
}
