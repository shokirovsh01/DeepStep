import {lazy,Suspense,useEffect,useState} from "react";
import {Link,useLocation} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import Globe from "./Globe56";
import {bodies,sections} from "./skyData";
import "./astronomy.css";

const Planetarium=lazy(()=>import("./Planetarium"));
const tabs={sky:"Планетарий",atlas:"Планеты 3D",system:"Солнечная система",stars:"Звёзды",worlds:"Экзопланеты",space:"Галактики",observe:"Наблюдения",dig:"Раскопки",museum:"Музей"};
const source={system:"solar-system/facts/",stars:"universe/stars/",worlds:"exoplanets/",space:"universe/galaxies/",observe:"moon/moon-phases/"};
const num=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:3});
const endpoint="/universe/archaeology/";

function Atlas({id,choose}){
 const [title,color,r,au,year,spin,type,about,slug]=bodies[id];
 return <>
 <nav>{bodies.map(([name,tint],k)=><button key={k} data-planet={k} aria-pressed={id===k} onClick={()=>choose(k)}><i style={{background:tint}}/>{name}</button>)}</nav>
 <div className="split56">
 <Globe key={id} id={id} color={color} label={title}/>
 <article><small>{type}</small><h2>{title}</h2><p>{about}</p>
 <dl>{[["Средний радиус",num(r)+" км"],["В радиусах Земли",num(r/6371)],["Вращение",num(Math.abs(spin))+" сут."+(spin<0?" ↶":"")],...(au?[["Орбита",num(au)+" а. е."],["Год",num(year*365.25)+" сут."],["Свет от Солнца",num(au*499/60)+" мин"]]:id===9?[["От Земли","≈ 384 400 км"]]:[])].map(([a,b])=><div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
 <a href={"https://science.nasa.gov/"+slug+"/"} target="_blank" rel="noreferrer">NASA · {title} ↗</a></article></div>
 <p>Вращай пальцем, мышью или стрелками. Поверхности стилизованы, масштаб и скорость вращения условны. Время вращения дано относительно звёзд, ↶ означает обратное направление. Для Солнца указано вращение экватора.</p>
 <a href="https://ssd.jpl.nasa.gov/planets/phys_par.html">Таблицы параметров NASA JPL ↗</a></>
}

function Orbits({choose}){
 const [days,set]=useState(0),[radius,move]=useState(1);
 return <article>
 <h2>Солнечная система</h2>
 <div className="orbits56">
 {bodies.slice(0,9).map(([name,color,,,year],k)=>{
 const a=k?days*2*Math.PI/(365.25*year)+k*2.4:0;
 const r=k*5.45;
 return <div key={name}>{k>0&&<span style={{width:r*2+"%",height:r*2+"%"}}/>}
 <Link title={name} aria-label={name} to="#atlas" onClick={()=>choose(k)} style={{left:50+r*Math.cos(a)+"%",top:50+r*Math.sin(a)+"%"}}><i style={{background:color,width:k?14:27,height:k?14:27,boxShadow:"0 0 15px "+color}}/></Link></div>
 })}</div>
 <label>Прошло земных суток · {days}<input type="range" min="0" max="3650" value={days} onChange={e=>set(+e.target.value)}/></label>
 <p>Сдвинь время и выбери планету. Это схема с круговыми орбитами, условными размерами и начальными положениями. Периоды обращения пропорциональны реальным.</p>
 <nav>{bodies.slice(0,9).map(([name,color],k)=><Link key={name} to="#atlas" onClick={()=>choose(k)}><i style={{background:color}}/>{name}</Link>)}</nav>
 <h3>Лаборатория Кеплера</h3>
 <label>Большая полуось орбиты · {num(radius)} а. е.<input type="range" min=".1" max="31" step=".1" value={radius} onChange={e=>move(+e.target.value)}/></label>
 <p>Для малой планеты у звезды массы Солнца P² ≈ a³. Один оборот займёт <b>{num(radius**1.5)} земных лет</b>.</p>
 <nav><Link to="/subjects?tab=9">Тренажёр орбит →</Link><Link to="/subjects?tab=14">Фазы Луны →</Link></nav>
 </article>
}

function Dig({museum}){
 const {user,loading}=useAuth();
 const [d,set]=useState(null),[busy,lock]=useState(false),[error,warn]=useState(""),[i,pick]=useState(0);
 useEffect(()=>{
  let live=true;
  if(user)api(endpoint).then(r=>{if(live)set(r)}).catch(e=>{if(live)warn(e.message)});
  return ()=>{live=false};
 },[user]);
 async function act(op,args){
  lock(true);warn("");
  try{set(await api(endpoint,{method:"POST",body:{op,site:i,revision:d.revision,...args}}))}
  catch(e){warn(e.message)}
  finally{lock(false)}
 }
 if(!user&&!loading)return <Link to="/login" state={{next:"/astronomy#dig"}}>Войти для участия в экспедиции →</Link>;
 if(!d)return <p>{error||"Загрузка экспедиции…"}</p>;
 const s=d.sites[i];
 return <><p>Игровая экспедиция · Вымышленные цивилизации. За расшифровку каждого артефакта — 2 кристалла, за всю коллекцию — 1 ядро.</p>
 <h2>Коллекция · {d.sites.filter(x=>x.done).length}/6</h2>
 {museum?<div className="books56">{d.sites.map((x,j)=><article key={j}><div className="relic56">{x.done?"◉✧◈☀♛△"[j]:"?"}</div><h3>{x.title}</h3><p>{x.done?x.relic:"Не расшифровано"}</p></article>)}</div>:<>
 <nav>{d.sites.map((x,j)=><button disabled={busy} key={j} onClick={()=>{pick(j);warn("")}} aria-pressed={i===j}>{x.done?"✓ ":""}{x.title}</button>)}</nav>
 <article><h2>{s.title}</h2>
 {error&&<p role="alert">{error} <button onClick={()=>location.reload()}>Обновить</button></p>}
 {!s.relic?<><p>Исследуй клетки. Число показывает расстояние до тайника в шагах по горизонтали и вертикали. Диагонали не считаются.</p>
 <div className="dig56">{Array.from({length:16},(_,j)=><button key={j} data-cell={j} disabled={busy||j in s.cells} onClick={()=>act("dig",{cell:j})}>{s.cells[j]??"✧"}</button>)}</div></>:<>
 <h3>{s.relic}</h3>{s.done?<Link data-done to="#museum">Награда получена · В музей →</Link>:<><p>{s.question}</p><nav>{s.answers.map((v,k)=><button disabled={busy} data-answer={k} key={k} onClick={()=>act("decode",{answer:k})}>{v}</button>)}</nav></>}</>}
 </article></>}</>
}

export default function Astronomy(){
 const key=useLocation().hash.slice(1),tab=Object.hasOwn(tabs,key)?key:"atlas";
 const [id,choose]=useState(3);
 return <main className="astro56">
 <header><small>DEEPSTEP　 /　 ОБСЕРВАТОРИЯ</small><h1>Астрономия</h1></header>
 <nav>{Object.entries(tabs).map(([k,v])=><Link key={k} aria-current={tab===k?"page":undefined} to={"#"+k}>{v}</Link>)}</nav>
 {tab==="sky"?<Suspense fallback={<p>Загружаем звёздный каталог…</p>}><Planetarium choose={choose}/></Suspense>:tab==="atlas"?<Atlas id={id} choose={choose}/>:sections[tab]?<>
 {tab==="system"?<Orbits choose={choose}/>:<h2>{tabs[tab]}</h2>}
 <div className="books56">{sections[tab].map(([title,text])=><article key={title}><h3>{title}</h3><p>{text}</p></article>)}</div>
 <a href={"https://science.nasa.gov/"+source[tab]}>Подробнее на сайте NASA ↗</a></>:<Dig museum={tab==="museum"}/>}
 </main>
}
