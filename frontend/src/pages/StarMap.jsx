import {useState,useEffect,useRef} from "react";
import {Link,Navigate} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import "./starmap.css";
import {Sprite,species} from "./Pets";
import Campaign from "./Campaign";

const points=[[16,38,"#ffc471"],[39,14,"#69ffe2"],[38,69,"#94bcff"],[64,35,"#d893ff"],[69,82,"#ff89ae"],[86,53,"#aaffe0"]];
const goods={ore:"Руда",ice:"Лёд",gem:"Кристалл",fuel:"Топливо",alloy:"Сплав",core:"Ядро"};
const pos=([x,y])=>({left:x+"%",top:y+"%"});
const endpoint="/universe/map/";

export default function StarMap(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Atlas key={user.id}/>:<Navigate to="/login" state={{next:"/universe/map"}}/>;
}

function Atlas(){
 const [d,set]=useState(null), [selected,pick]=useState(null), [qty,amount]=useState(0);
 const [error,warn]=useState(""), [time,tick]=useState(Date.now()), [busy,lock]=useState(false);
 const pending=useRef(false);
 async function refresh(body){
  if(pending.current && (!body || pending.current.write))return;
  const task={write:!!body};
  pending.current=task;
  if(body)lock(true);
  try{
   const data=await api(endpoint,body?{method:"POST",body}:{});
   if(pending.current!==task)return;
   set({...data,received:Date.now()}); tick(Date.now());warn("");
   if(body){pick(null);amount(0)}
  }catch(e){if(pending.current===task){warn(e.message||"Нет связи. Обнови карту.");if(body)window.scrollTo(0,0)}}
  finally{if(pending.current===task){pending.current=false;lock(false)}}
 }
 useEffect(()=>{
  refresh();
  const id=setInterval(()=>{if(!document.hidden)refresh()},15000);
  return ()=>clearInterval(id);
 },[]);
 useEffect(()=>{
  if(!d?.trip)return;
  const id=setInterval(()=>tick(Date.now()),500);
  return ()=>clearInterval(id);
 },[d?.trip]);
 if(!d)return <div className="atlas50">{error||"Загрузка карты…"} {error&&<button onClick={()=>refresh()}>Повторить</button>}</div>;
 const {at,nodes,trip,stock,clan}=d;
 const i=selected??trip?.to??at, n=nodes[i];
 const send=(op,extra={})=>refresh({...extra,op,revision:d.revision,clan,qty,to:i});
 const left=trip?Math.max(0,trip.end-d.now-(time-d.received)/1000):0;
 const growth=d.pets?.[d.companion]?.growth??0;
 const level=growth>=8?3:growth>=3?2:1;
 const marker=trip?[0,1].map(k=>points[trip.to][k]+(points[at][k]-points[trip.to][k])*left/(trip.end-trip.start)):points[at];
 const cap=stock.fuel?Math.min(stock[n.give],d.capacity):0;
 return <main className="atlas50">
 <nav><Link to="/astronomy#sky">Планетарий</Link><Link to="/astronomy">Астрономия</Link><Link to="/astronomy#dig">Раскопки</Link><Link to="/universe/farm">Теплицы</Link><Link to="/universe/fishing">Рыбалка</Link><Link to="/universe/pets">Питомцы</Link><Link to="/universe/station">✧ Станция</Link><Link to="/alliance">База альянса</Link><Link to="/orbit/economy">Склад и флот</Link><Link to="/challenges">Пройти тест ↗</Link></nav>
 <h1>Карта вселенной</h1>
 {d.companion&&<p>{species[d.companion][0]} · {species[d.companion][2](level)}</p>}
 <div className="stock50">{Object.entries(goods).map(([k,v])=><span key={k}>{v} <b>{stock[k]}</b></span>)}</div>
 {error&&<p role="alert">{error} <button onClick={()=>refresh()}>Обновить</button></p>}
 <div className="layout50">
 <section className="sky50" aria-label="Выбор системы">
 <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{d.edges.map(([a,b])=>{
 const on=[a,b].includes(at)&&[a,b].includes(trip?.to??i)&&at!==(trip?.to??i);
 return <line key={a+"-"+b} x1={points[a][0]} y1={points[a][1]} x2={points[b][0]} y2={points[b][1]} stroke={on?"#ffdf86":"#c2ddff80"} strokeWidth={on?2:1} vectorEffect="non-scaling-stroke" strokeDasharray={on?"":"4 5"}/>
 })}</svg>
 {nodes.map((s,j)=><button key={j} aria-pressed={i===j} style={{...pos(points[j]),"--sun":points[j][2],"--zone":s.owner?"hsl("+s.owner.id*137.51+" 85% 68%)":"transparent"}} onClick={()=>{pick(j);amount(0)}}>
 <i/>{s.battle?"⚔ ":""}{s.name}<small>{s.owner?.title||(s.ranks.length?"Спорная":"Свободна")}</small></button>)}
 <strong aria-hidden="true" style={pos(marker)}>{d.companion?<Sprite kind={d.companion} level={level}/>:"✦"}</strong>
 </section>
 <section className="panel50">
 {trip?<div role="status">{nodes[at].name} → {nodes[trip.to].name} · {trip.qty?goods[trip.receive]+" × "+trip.qty:"Разведка"}
 <button data-land disabled={busy||left>0} onClick={()=>send("land")}>{left?"До прибытия · "+Math.ceil(left)+" с":"Пристыковаться"}</button></div>:<small>✦ Вы здесь · {nodes[at].name}</small>}
 <h2>{n.name}</h2>
 {!trip&&(i===at?<><p>Выбери соседнюю систему по пунктирной линии для перелёта или торговли.</p>
 {clan?<button data-claim disabled={busy||!d.xp} onClick={()=>send("claim")}>Вложить в влияние · {d.xp} XP</button>:<Link to="/clans">Вступить в клан для борьбы за влияние →</Link>}</>:n.nearby?<><p>{goods[n.give]} → {goods[n.receive]} · 1 к 1</p>
 <label>Груз <select value={qty} onChange={e=>amount(+e.target.value)}>{Array.from({length:cap+1},(_,k)=><option key={k} value={k}>{k?k+" ед.":"Без груза"}</option>)}</select></label>
 <p>Без груза бесплатно. Для обмена нужно 1 топливо и товар со склада. Вместимость · {d.capacity}</p>
 <button data-fly disabled={busy||qty>cap} onClick={()=>send("fly")}>{qty?"Торговать":"Лететь"} · {n.seconds} с</button></>:<p>Прямого пути нет. Лети через соседние системы.</p>)}
 <h3>Влияние · {n.owner?.title||(n.ranks.length?"Ничья":"Нет владельца")}</h3>
 {n.ranks.map(r=><div key={r.id}>{r.title}{r.id===clan?" (вы)":""} · {r.score} XP</div>)}
 <p>XP за тесты можно вложить один раз в месте посадки. Лидер контролирует систему до смены лидера или конца недели. При ничьей территория нейтральна.</p>
 <small>Сброс · {new Date(d.reset*1000).toLocaleString("ru-RU")}</small>
 </section></div>
 <Campaign d={d} i={i} send={send} busy={busy} pick={j=>{pick(j);amount(0)}}/>
 {d.log.length>0&&<section className="panel50"><h3>Последние рейсы</h3>{d.log.map(t=><p key={t.start}>{nodes[t.origin].name} → {nodes[t.to].name} · {t.qty?t.qty+" × "+goods[t.give]+" → "+t.qty+" × "+goods[t.receive]:"Без груза"}{t.ore?" · Руда +"+t.ore:""}</p>)}</section>}
 </main>
}
