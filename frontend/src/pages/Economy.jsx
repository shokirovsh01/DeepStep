import {useState,useEffect,useRef} from "react";
import {Link} from "react-router-dom";
import {api} from "../api/client";
import Fleet from "./Fleet";
import "./economy.css";

const goods={ore:"Руда",ice:"Лёд",gem:"Кристалл",alloy:"Сплав",fuel:"Топливо",core:"Ядро"};
const icons=["⛰","❄","♦","⬡","◈","✦"];
const colors=["#ffbb8b","#93e5ff","#ddb4ff","#c1ceff","#68f4d4","#ffe088"];
const messages={build:"Корабль построен",engine:"Двигатель улучшен",launch:"Корабль в пути",dock:"Корабль вернулся, награда на складе",mine:"Ресурсы на складе",craft:"Производство завершено",upgrade:"Шахта улучшена",offer:"Предложение отправлено",cancel:"Предложение отменено",decline:"Обмен отклонён",accept:"Обмен завершён"};
const date=n=>new Date(n*1000).toLocaleString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
function terms(o,sent){
 const a=o.qty+" × "+goods[o.give],b=o.price+" × "+goods[o.want];
 return "Отдаёшь "+(sent?a:b)+" · получаешь "+(sent?b:a);
}
export default function Economy(){
 const [data,set]=useState(null),[busy,wait]=useState(false),[notice,say]=useState(""),[error,warn]=useState("");
 const [room,choose]=useState(""),[give,send]=useState("ore"),[want,ask]=useState("ice");
 const [qty,amount]=useState(1),[price,request]=useState(1),[count,batch]=useState(1);
 const [seconds,tick]=useState(0);
 const pending=useRef(false);
 const loaded=!!data;
 useEffect(()=>{if(loaded&&location.hash==="#fleet")document.getElementById("fleet")?.scrollIntoView()},[loaded]);
 async function load(body,quiet=false){
   if(pending.current && (quiet || !pending.current.quiet))return;
   const request={quiet};
   pending.current=request;
   if(!quiet){wait(true);say("")}
   try{
     const r=await api("/orbit/?economy=1",body?{method:"POST",body:{action:"economy",revision:data.revision,...body}}:{});
     if(pending.current!==request)return;
     set(r);tick(r.seconds);warn("");
     if(body)say(messages[body.op]);
   }catch(e){if(pending.current===request)warn(e.status===400?e.message:"Не удалось получить данные. Обнови склад перед повтором.")}
   finally{if(pending.current===request){pending.current=null;wait(false)}}
 }
 useEffect(()=>{
   load();
   const refresh=()=>{if(!document.hidden)load(null,true)};
   const timer=setInterval(refresh,15000);
   const clock=setInterval(()=>tick(n=>Math.max(0,n-1)),1000);
   document.addEventListener("visibilitychange",refresh);
   return ()=>{clearInterval(timer);clearInterval(clock);document.removeEventListener("visibilitychange",refresh)};
 },[]);
 useEffect(()=>{if(data&&seconds===0)load(null,true)},[seconds,data]);
 const r=data?.peers[room]?room:Object.keys(data?.peers||{})[0];
 const options=Object.entries(goods).map(([k,v])=><option key={k} value={k}>{v}</option>);
 return <div className="eco45">
  <nav><Link to="/universe/station">✧ Станция</Link><Link to="/universe/map">Карта вселенной</Link><Link to="/alliance">База альянса</Link><a href="#fleet">Флотилия</a><Link to="/orbit">← Моя планета</Link><Link to="/orbit/atlas">Атлас друзей</Link><button disabled={busy} onClick={()=>load()}>Обновить</button></nav>
  <div className="notice45" role="status">{error||notice||(!data?"Подключаемся к колонии…":"")}</div>
  {data&&<>
   <section className="mine45">
    <small>ШАХТА · УРОВЕНЬ {data.level} / 5</small>
    <h1>Экономика планеты</h1>
    <p>Добыча идёт и без тебя до 8 часов. Новая партия через {seconds} с.</p>
    {data.bonus&&<p>Бонус рельефа · {goods[data.bonus]} +1/мин</p>}
    <div className="row45">
     <button className="primary45" data-op="mine" disabled={busy||!data.ready.ore} onClick={()=>load({op:"mine"})}>Собрать · {Object.values(data.ready).reduce((a,b)=>a+b,0)}</button>
     {data.level<5&&<button data-op="upgrade" disabled={busy||data.free.core<data.level*2} onClick={()=>load({op:"upgrade"})}>Улучшить · Ядро × {2*data.level}</button>}
    </div>
   </section>
   <h2>Склад</h2>
   <div className="stock45">{Object.keys(goods).map((k,i)=><article key={k} style={{"--ore":colors[i]}}>
    <span aria-hidden="true">{icons[i]}</span> {goods[k]}<strong data-stock={k}>{data.free[k]}</strong>
    {data.rates[k]&&<small>+{data.rates[k]}/мин · к сбору {data.ready[k]}</small>}
    {data.stock[k]>data.free[k]&&<small>Резерв · {data.stock[k]-data.free[k]}</small>}
   </article>)}</div>
   {data.fleet&&<Fleet data={data} goods={goods} busy={busy} load={load}/>}
   <div className="columns45">
    <section><h2>Завод</h2>
     <label>Размер партии<select value={count} onChange={e=>batch(+e.target.value)}>{[1,2,5,10,25,50,99].map(n=><option key={n}>{n}</option>)}</select></label>
     {Object.entries(data.recipes).map(([k,cost])=><article key={k}>
       <strong>{goods[k]} × {count}</strong>
       <p>{Object.entries(cost).map(([id,n])=>goods[id]+" × "+n*count).join(" + ")}</p>
       <button data-op={k} disabled={busy||Object.entries(cost).some(([id,n])=>data.free[id]<n*count)} onClick={()=>load({op:"craft",product:k,count})}>Произвести</button>
     </article>)}
    </section>
    <section><h2>Обмен с другом</h2>
     {!r?<Link to="/friends">Добавить друга →</Link>:<form onSubmit={e=>{e.preventDefault();load({op:"offer",room:r,give,want,qty:+qty,price:+price})}}>
      <label>Получатель<select value={r} onChange={e=>choose(e.target.value)}>{Object.entries(data.peers).map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>
      <label>Отдаю<select value={give} onChange={e=>send(e.target.value)}>{options}</select></label>
      <label>Количество · доступно {data.free[give]}<input type="number" required min="1" max={Math.min(9999,data.free[give])} value={qty} onChange={e=>amount(e.target.value)}/></label>
      <label>Хочу получить<select value={want} onChange={e=>ask(e.target.value)}>{options}</select></label>
      <label>Количество<input type="number" required min="1" max="9999" value={price} onChange={e=>request(e.target.value)}/></label>
      <p>{data.offers[r]?"У тебя уже есть предложение этому другу.":give===want?"Выбери разные товары.":"Товар резервируется на 24 часа. При отмене или отказе резерв снимается."}</p>
      <button className="primary45" data-op="offer" disabled={busy||!!data.offers[r]||give===want||+qty>data.free[give]}>Предложить обмен</button>
     </form>}
    </section>
   </div>
   {[false,true].map(sent=>{
     const items=Object.entries(sent?data.offers:data.incoming);
     return <section key={String(sent)}><h2>{sent?"Отправленные":"Входящие"} · {items.length}</h2>
     {items.map(([id,o])=><article key={o.id}>
       <strong>{data.peers[id]}</strong> · до {date(o.until)}
       <p>{terms(o,sent)}</p>
       <div className="row45">
       {!sent&&<button className="primary45" data-op="accept" disabled={busy||data.free[o.want]<o.price} onClick={()=>load({op:"accept",room:id,id:o.id})}>{data.free[o.want]<o.price?"Не хватает ресурсов":"Принять"}</button>}
       <button disabled={busy} onClick={()=>load({op:sent?"cancel":"decline",room:id,id:o.id})}>{sent?"Отменить":"Отклонить"}</button>
       </div>
     </article>)}</section>
   })}
   <section><h2>История обменов</h2>
    {!data.history.length&&<p>Здесь появятся последние 20 решений по сделкам.</p>}
    {data.history.map(o=><article key={o.id} data-result={o.result}><strong>{o.peer} · {messages[o.result]}</strong> · {date(o.at)}<p>{terms(o,o.sent)}</p></article>)}
   </section>
  </>}
 </div>
}