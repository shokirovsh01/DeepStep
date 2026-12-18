import {useState,useEffect,useRef} from "react";
import {Link,Navigate} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import "./farm.css";

const names={mint:"Лунная мята",berry:"Ягоды Ориона",sun:"Солнечный плод"};
const colors={mint:"#83ffe1",berry:"#ed95ff",sun:"#ffbe61"};
const url="/universe/farm/";

function Plant({kind,ratio}){
 return <svg viewBox="0 0 180 135" aria-hidden="true" style={{color:colors[kind]}}>
 <ellipse cx="90" cy="115" rx="65" ry="12" fill="#051427" stroke="currentColor"/>
 <ellipse cx="90" cy="112" rx="55" ry="7" fill="currentColor" opacity=".3"/>
 {kind&&<g transform={"translate(90 111) scale("+(.38+.62*ratio)+")"}>
 <path d="M0 0Q-8 -48 0 -85" stroke="#99e4b1" strokeWidth="5" fill="none"/>
 {[0,1,2,3].map(j=><g key={j} transform={"translate(-3 "+(-12-j*16)+") scale("+(j%2?1:-1)+" 1)"}>
 <path d="M0 0Q-2 -35 47 -34Q41 3 0 0" fill="currentColor" opacity={.54+j*.12}/>
 <path d="M0 0L34 -25" stroke="#16454c" strokeWidth="2"/></g>)}
 {ratio>=.5&&<g fill="currentColor" stroke="#fff9" strokeWidth="2">
 <circle cy="-87" r={ratio===1?16:8}/>{ratio===1&&<><circle cx="-29" cy="-56" r="10"/><circle cx="26" cy="-40" r="13"/></>}</g>}
 </g>}</svg>
}

export default function Farm(){
 const {loading,user}=useAuth();
 if(loading)return null;
 return user?<Garden key={user.id}/>:<Navigate to="/login" state={{next:"/universe/farm"}}/>;
}

function Garden(){
 const [d,set]=useState(null),[seed,pick]=useState("mint"),[clock,tick]=useState(Date.now());
 const [busy,lock]=useState(false),[error,warn]=useState(""),[msg,note]=useState("");
 const request=useRef(null);
 async function update(body){
  if(request.current&&(!body||request.current.write))return;
  const task={write:!!body};
  request.current=task;
  if(body){lock(true);warn("");note("")}
  try{
   const data=await api(url,body?{method:"POST",body}:{});
   if(request.current!==task)return;
   tick(Date.now());set({...data,received:Date.now()});
   if(body)note(({plant:"Посажено",water:"Грядка полита",harvest:"Урожай на складе",expand:"Теплица построена",auto:"Полив настроен",offer:"Предложение отправлено",buy:"Покупка на складе",cancel:"Резерв снят",decline:"Предложение отклонено",sell:"Руда на складе"})[body.op]);
  }catch(e){if(request.current===task)warn(e.message||"Нет связи")}
  finally{if(request.current===task){request.current=null;lock(false)}}
 }
 useEffect(()=>{
  update();
  const id=setInterval(()=>{if(!document.hidden)update()},15000);
  const timer=setInterval(()=>tick(Date.now()),1000);
  return ()=>{clearInterval(id);clearInterval(timer)};
 },[]);
 const reload=()=>{warn("");update()};
 if(!d)return <p>{error||"Открываем теплицу…"} {error&&<button onClick={reload}>Повторить</button>}</p>;
 const act=(op,args={})=>update({...args,op,revision:d.revision});
 const now=d.now+Math.floor((clock-d.received)/1000);
 return <main className="farm55">
 <nav><Link to="/universe/map">← Карта</Link><Link to="/universe/station">Станция</Link><Link to="/orbit/economy">Добыть лёд и руду ↗</Link></nav>
 <header><small>ОРБИТАЛЬНАЯ ФЕРМА　/　{d.beds.length/2} из 3 теплиц</small>
 <h1>Звёздный сад</h1><p>Собрано плодов · {d.harvested}</p>
 <strong>Лёд {d.stock.ice}　 Руда {d.stock.ore}　 Кристаллы {d.stock.gem}</strong></header>
 <div className="notice55" role="status">{error?<>{error} <button onClick={reload}>Обновить</button></>:msg}</div>
 <h2>Выбери семена</h2>
 <div className="tiles55">{Object.entries(d.crops).map(([k,[time,n]])=><button key={k} aria-pressed={seed===k} onClick={()=>pick(k)}>{names[k]}<br/>{time} с · {n} шт.</button>)}</div>
 <p>Семена бесплатны. Для роста нужен один полив за 1 лёд. При автополиве лёд списывается сразу при посадке. Урожай созреет и без тебя.</p>
 <nav><button data-auto aria-pressed={d.auto} disabled={busy} onClick={()=>act("auto")}>Автополив · {d.auto?"вкл":"выкл"}</button>
 {d.beds.length<6&&<button disabled={busy||d.stock.ore<5||d.stock.gem<1} onClick={()=>act("expand")}>+ Теплица · 5 руды и 1 кристалл</button>}</nav>
 <div className="beds55">{d.beds.map((bed,i)=>{
 const duration=bed?d.crops[bed.crop][0]:1;
 const left=bed?.start?Math.max(0,bed.start+duration-now):duration;
 const op=!bed?"plant":!bed.start?"water":"harvest";
 const dry=!d.stock.ice&&(op==="water"||op==="plant"&&d.auto);
 return <article key={i}><small>Теплица {1+Math.floor(i/2)} · Грядка {i%2+1}</small>
 <Plant kind={bed?.crop} ratio={1-left/duration}/>
 <h3>{bed?names[bed.crop]:"Свободно"}</h3>
 <button data-bed={i} data-op={op} disabled={busy||dry||op==="harvest"&&left>0} onClick={()=>act(op,{bed:i,crop:seed})}>
 {dry?"Нужен лёд":op==="plant"?"Посадить":op==="water"?"Полить":left?"Созреет через "+left+" с":"Собрать урожай"}</button></article>
 })}</div>
 <h2>Склад урожая</h2>
 <div className="tiles55">{Object.entries(d.available).map(([k,n])=><article key={k}>
 <h3>{names[k]}</h3><p data-bin={k}>Свободно {n} из {d.bin[k]}</p>
 <button disabled={busy||!n} onClick={()=>act("sell",{crop:k,qty:n})}>Продать {n} шт. за {n*d.crops[k][2]} руды</button></article>)}</div>
 <h2>Рынок друзей</h2>
 <p>Цена указывается за всю партию. Предложение резервирует плоды на 24 часа.</p>
 <button data-refresh disabled={busy} onClick={reload}>Обновить рынок</button>
 {Object.keys(d.peers).length?<form onSubmit={ev=>{
 ev.preventDefault();
 const fields=Object.fromEntries(new FormData(ev.currentTarget));
 act("offer",{...fields,price:+fields.price,qty:+fields.qty});
 }}>
 <label>Друг<select name="room">{Object.entries(d.peers).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Урожай<select name="crop">{Object.entries(names).map(([k,v])=><option key={k} value={k}>{v} ({d.available[k]})</option>)}</select></label>
 <label>Штук<input type="number" name="qty" min="1" defaultValue="1" required/></label>
 <label>Цена в руде<input type="number" name="price" min="1" max="9999" defaultValue="2" required/></label>
 <button data-offer disabled={busy}>Предложить</button>
 </form>:<Link to="/friends">Добавить друга →</Link>}
 {[false,true].map(sent=>Object.entries(sent?d.offers:d.incoming).map(([room,o])=><article key={room}>
 <p>{sent?"Для":"От"} {d.peers[room]} · {names[o.crop]} × {o.qty} · {o.price} руды</p>
 {!sent&&<button data-buy disabled={busy||d.stock.ore<o.price} onClick={()=>act("buy",{room,id:o.id})}>Купить</button>} <button disabled={busy} onClick={()=>act(sent?"cancel":"decline",{room,id:o.id})}>{sent?"Отменить":"Отклонить"}</button></article>))}
 </main>
}
