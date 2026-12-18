import {useState,useEffect,useRef} from "react";
import {Link,Navigate} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import "./fishing.css";

const waters=[
 ["Лазурная лагуна","#6af4ef","Лучик","Лунный парус","Стеклянный дракон"],
 ["Ледяной пролив","#a4cbff","Иней","Полярный хвост","Кристальный змей"],
 ["Сады прилива","#aaf39e","Листок","Коралловый гребень","Нефритовый страж"],
 ["Огненная впадина","#ffad72","Искра","Медный плавник","Огненный левиафан"],
 ["Море снов","#e99cff","Дымка","Сиреневый веер","Сумеречный призрак"],
 ["Золотая бездна","#ffe290","Блик","Солнечный парус","Звёздный император"]
];
const rarity=["Обычный","Редкий","Легендарный"];
const nameOf=k=>waters[Math.floor(k/3)][2+k%3];
const url="/universe/fishing/";

function Fish({id}){
 const tier=id%3;
 return <svg className="fin54" viewBox="0 0 160 96" aria-hidden="true" style={{color:waters[Math.floor(id/3)][1]}}>
 <g stroke="#0b2542" strokeWidth="2" fill="currentColor" strokeLinejoin="round">
 <path d={["M58 50L10 20 20 48 10 76Z","M60 48Q9 13 2 12L22 48 2 84Q28 77 60 48","M56 50Q33 8 3 8Q37 43 5 50Q33 58 3 89Q41 74 56 50"][tier]}/>
 <path d={tier?"M56 35L38 3 64 16 74 4 101 33M51 60L47 90 89 62":"M52 33L73 13 93 38"}/>
 <path d="M36 49Q88 -9 145 48Q104 103 36 49Z"/>
 <path d="M45 53Q92 71 141 51Q96 97 45 53" fill="white" opacity=".55" stroke="none"/>
 <path d="M94 43Q71 38 65 63Q92 62 94 43Z" fill="#144969"/>
 <circle cx="118" cy="42" r="7" fill="#0b2542"/><circle cx="120" cy="40" r="2.6" fill="white" stroke="none"/>
 {tier===2&&<path d="M99 24L91 6 108 15 114 2 119 17 136 11 126 31Z" fill="#ffd96c"/>}
 </g></svg>
}

export default function Fishing(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Reef key={user.id}/>:<Navigate to="/login" state={{next:"/universe/fishing"}}/>;
}

function Reef(){
 const [d,set]=useState(null),[depth,choose]=useState(0),[error,warn]=useState(""),[busy,lock]=useState(false);
 const [clock,tick]=useState(Date.now()),pending=useRef(false);
 async function request(body){
  if(pending.current)return;
  pending.current=true;lock(true);warn("");
  try{
   let data;
   try{data=await api(url,body?{method:"POST",body}:{})}
   catch(e){
    if(!body)throw e;
    warn(e.message);data=await api(url);
   }
   tick(Date.now());set({...data,received:Date.now()});
   if(data.cast)choose(data.cast.depth);
  }catch(e){warn(e.message||"Нет связи")}
  finally{pending.current=false;lock(false)}
 }
 useEffect(()=>{request()},[]);
 useEffect(()=>{
  if(!d?.cast)return;
  const timer=setInterval(()=>tick(Date.now()),200);
  return ()=>clearInterval(timer);
 },[d?.cast]);
 if(!d)return <div>{error||"Открываем океан…"}{error&&<button onClick={()=>request()}>Повторить</button>}</div>;
 const time=d.now+Math.floor((clock-d.received)/1000);
 const c=d.cast,expired=c&&time>=c.end,bite=c&&!expired&&time>=c.bite;
 const action=(op)=>request({op,depth,revision:d.revision});
 const zone=waters[d.sector], collected=Object.keys(d.tank);
 return <main className="reef54" style={{"--sea":zone[1]}}>
 <nav><Link to="/universe/map">← Сменить систему</Link><Link to="/universe/station">Станция</Link><Link to="/orbit/economy">Добыть ресурсы</Link></nav>
 {error&&<p role="alert">{error}</p>}
 <div className="grid54">
 <section className="water54" data-bite={!!bite}>
 <small>{d.systems[d.sector]}　 /　 ОКЕАН 0{d.sector+1}</small><h1>{zone[0]}</h1>
 <div className="pool54" aria-hidden="true">
 {d.last?<Fish id={d.last.key}/>:<><Fish id={3*d.sector}/><Fish id={3*d.sector+1}/></>}
 {c&&!expired&&<i/>}
 </div>
 {d.flying?<Link to="/universe/map">Заверши перелёт, чтобы рыбачить →</Link>:<>
 <nav>{["Мелководье","Глубина"].map((v,i)=><button key={v} disabled={busy||!!c&&!expired} aria-pressed={depth===i} onClick={()=>choose(i)}>{v}</button>)}</nav>
 <p>Шанс легендарного улова · {5*d.level+depth*10}%　Время на подсечку · {9-4*depth+d.level} с</p>
 <button className="cast54" data-op={bite?"reel":"cast"} disabled={busy||!!c&&!expired&&!bite} onClick={()=>action(bite?"reel":"cast")}>
 {bite?"Клюёт! Подсечь · "+(c.end-time)+" с":c&&!expired?"Ждём поклёвку…":expired?"Сорвалась! Забросить снова":"Забросить удочку"}</button>
 <div role="status">{d.last?<strong data-fish>{nameOf(d.last.key)} · {rarity[d.last.key%3]} · {d.last.weight} г</strong>:bite?"Сейчас!":!c?"После поклёвки нажми «Подсечь».":""}</div></>}
 </section>
 <section><h2>Снасти · {d.level}/3</h2>
 <p>Руда {d.stock.ore}　Кристаллы {d.stock.gem}</p>
 {d.level<3?<button data-upgrade disabled={busy||d.flying||!!c&&!expired||d.stock.ore<5*d.level||d.stock.gem<d.level} onClick={()=>action("upgrade")}>Улучшить · Руда × {5*d.level}, кристалл × {d.level}</button>:<strong>Максимальный уровень</strong>}
 <p>Каждый уровень даёт ещё секунду на подсечку и повышает шанс легендарного улова на 5 п. п.</p>
 <h2>Турнир друзей</h2><p>Сумма пяти лучших уловов за неделю. До {new Date(d.reset*1000).toLocaleString("ru-RU")}.</p>
 {d.board.map(r=><p key={r.name} data-score>{r.me?"✦ Ты":r.name} · {r.score} г</p>)}
 <button data-refresh disabled={busy} onClick={()=>request()}>Обновить результаты</button> <Link to="/friends">Друзья →</Link>
 </section></div>
 <section><h2>Аквариум · {collected.length}/18</h2>
 <p>В каждом океане водятся три уникальных вида. В аквариуме сохраняются все открытия и рекордный вес каждого вида.</p>
 <div className="tank54">{waters.flatMap((w,i)=>rarity.map((r,j)=>{
 const key=i*3+j,item=d.tank[key];
 return <article key={key} data-found={!!item}><small>{d.systems[i]} · {r}</small><Fish id={key}/>
 <strong>{item?nameOf(key):"Не открыт"}</strong>{item&&<p>Поймано {item.count} · Рекорд {item.record} г</p>}</article>
 }))}</div></section>
 </main>
}
