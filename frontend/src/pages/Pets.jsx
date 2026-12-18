import {useEffect,useState} from "react";
import {Link,Navigate} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import "./pets.css";

export const species={
 nova:["Нова","#91eaff",n=>"Сокращает время полёта на "+n*10+"% (минимум 5 с)"],
 atlas:["Атлас","#ffbc73",n=>"Вместимость корабля +"+n],
 mica:["Мика","#d6a2ff",n=>"Находит руду при посадке +"+n]
};

export function Sprite({kind,level=1,egg=false}){
 return <svg className="pet53" viewBox="0 0 160 144" aria-hidden="true" style={{color:species[kind][1]}}>
 <ellipse cx="80" cy="131" rx="49" ry="6" fill="currentColor" opacity=".25"/>
 <g fill="currentColor" stroke="#10152e" strokeWidth="3" strokeLinejoin="round">
 {egg?<><path d="M80 18C44 18 9 121 80 121S116 18 80 18Z"/><path d="M44 71L61 84 82 63 99 81 116 70" fill="none"/></>:<>
 {level>=2&&<path d="M50 82Q18 82 6 44Q0 99 55 109M110 82Q142 82 154 44Q160 99 105 109"/>}
 <ellipse cx="80" cy="95" rx="34" ry="29"/>
 <ellipse cx="57" cy="117" rx="13" ry="8"/><ellipse cx="103" cy="117" rx="13" ry="8"/>
 {kind==="nova"?<path d="M37 66L25 9 69 40H91L135 9 123 66Z"/>:kind==="atlas"?<path d="M49 77Q6 81 15 28Q38 57 57 38H103Q122 57 145 28Q154 81 111 77Z"/>:<path d="M80 55Q60 12 46 15M80 55Q100 12 114 15" fill="none" stroke="currentColor" strokeWidth="6"/>}
 <ellipse cx="80" cy="63" rx="50" ry="36"/>
 <ellipse cx="80" cy="68" rx="40" ry="23" fill="#141c38"/>
 <path d="M56 60v10M104 60v10M75 74q5 6 10 0" stroke="white" strokeLinecap="round" strokeWidth="5" fill="none"/>
 <path d="M54 44Q72 30 95 39" stroke="white" strokeWidth="5" fill="none" opacity=".6"/>
 {level===3&&<path d="M62 28L55 7 70 16 80 3 90 16 105 7 98 28Z" fill="#ffe178"/>}
 </>}
 </g></svg>
}

export default function Pets(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Nursery key={user.id}/>:<Navigate to="/login" state={{next:"/universe/pets"}}/>;
}
const url="/universe/map/";
function Nursery(){
 const [d,set]=useState(null),[error,warn]=useState(""),[busy,lock]=useState(false),[clock,tick]=useState(Date.now());
 useEffect(()=>{
  let live=true;
  api(url).then(data=>{if(live)set({...data,received:Date.now()})}).catch(e=>{if(live)warn(e.message)});
  return ()=>{live=false};
 },[]);
 useEffect(()=>{
  if(!d?.egg)return;
  const id=setInterval(()=>tick(Date.now()),500);
  return ()=>clearInterval(id);
 },[d?.egg]);
 async function act(op,kind){
  lock(true);warn("");
  try{
   const data=await api(url,{method:"POST",body:{op,kind,revision:d.revision}});
   tick(Date.now());set({...data,received:Date.now()});
  }catch(e){warn(e.message)}
  finally{lock(false)}
 }
 const count=d&&Object.keys(d.pets).length;
 return <main className="nursery53">
 <nav><Link to="/universe/map">← Карта вселенной</Link><Link to="/universe/station">Станция</Link><Link to="/orbit/economy">Добыть ресурсы ↗</Link></nav>
 <header><small>ОРБИТАЛЬНЫЙ ПИТОМНИК</small><h1>Спутники</h1>
 <p>Выбери одного спутника для рейсов по карте. Кормление и посадка дают по одному очку роста. На 3 и 8 очках питомец меняет облик и усиливает способность.</p>
 {d&&<strong>Коллекция {count}/3　·　Лёд {d.stock.ice}　·　Кристаллы {d.stock.gem}</strong>}</header>
 {error&&<p role="alert">{error} <button onClick={()=>location.reload()}>Обновить</button></p>}
 {!d&&!error&&<p>Загружаем коллекцию…</p>}
 {d?.trip&&<p>Уход и смена спутника доступны после посадки.</p>}
 {d&&<div className="pack53">{Object.entries(species).map(([kind,[name,color,skill]])=>{
 const p=d.pets[kind], growing=d.egg?.kind===kind, active=d.companion===kind;
 const left=growing?Math.max(0,d.egg.ready-d.now-Math.floor((clock-d.received)/1000)):0;
 const level=p?.growth>=8?3:p?.growth>=3?2:1;
 const disabled=busy||!!d.trip;
 return <article key={kind} data-kind={kind} style={{"--tone":color}}>
 <small>{active?"● В экипаже":p?"В питомнике":growing?"Инкубатор":"Яйцо"}</small>
 <Sprite kind={kind} level={level} egg={!p}/>
 <h2>{name}</h2><p>{skill(level)}</p>
 {p?<><progress max="8" value={p.growth}/><p aria-live="polite">{["","Малыш","Крылатый","Звёздный"][level]} · Рост {p.growth}/8 · Рейсы {p.flights}</p>
 {level<3&&<button data-feed disabled={disabled||!d.stock.ice} onClick={()=>act("feed",kind)}>Покормить · 1 лёд</button>}
 {active?<Link to="/universe/map">К полёту →</Link>:<button disabled={disabled} onClick={()=>act("equip",kind)}>Взять в экипаж</button>}</>:growing?
 <button data-hatch disabled={disabled||left>0} onClick={()=>act("hatch",kind)}>{left?"Вылупление · "+left+" с":"Помочь вылупиться"}</button>:
 <button data-egg disabled={disabled||!!d.egg||!!count&&d.stock.gem<2} onClick={()=>act("incubate",kind)}>{d.egg?"Инкубатор занят":count?"Вывести · 2 кристалла":"Вывести бесплатно"}</button>}
 </article>
 })}</div>}
 </main>
}
