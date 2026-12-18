import {reducedMotionQuery} from "../motion";
import {Fleet,Workshop,Vessel} from "./FlightRoom";
import {useSearchParams} from "react-router-dom";
import {api} from "../api/client";
import "./celestial.css";
import {useEffect, useMemo, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {useI18n} from "../context/useI18n";
import {galaxyCopy, systems} from "./galaxyData";
import "./pilot.css";

const coords = [[22,16],[75,16],[85,48],[15,48],[26,80],[74,80]];
const paints = ["#75edff","#ffae78","#d299ff"];
const keys = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],
  KeyA:[-1,0],KeyD:[1,0],KeyW:[0,-1],KeyS:[0,1]};
const words = {
  ru:["Карта","Веди корабль пальцем, мышью или стрелками","Открыть","Цвет корабля"],
  en:["Map","Drag, tap or use arrow keys to fly","Open","Ship colour"],
  tg:["Харита","Бо ангушт, муш ё тирчаҳо парвоз кун","Кушодан","Ранги киштӣ"]
};


import {ports,secrets,climate,loadLog,personal,palettes,weather} from "./flightWorlds";
import Landing from "./Landing";
import "./voyage15.css";
import {sectorWorlds} from "./sectors";
export default function Pilot(){
 const {user,loading}=useAuth();
 const [params,change]=useSearchParams();
 const room=params.get("fleet");
 if(loading)return null;
 if(room&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(room)){
  if(!user)return <main className="fleet17"><p>Войди в аккаунт и открой приглашение снова. <Link to="/login">Войти</Link></p></main>;
  return <Fleet key={room} room={room} viewer={user.username} leave={()=>change({})}/>;
 }
 return <Voyage key={user?.username||""} viewer={user?.username} launch={()=>change({fleet:crypto.randomUUID()})}/>;
}
function Voyage({viewer,launch}){
 const field=useRef(null),ship=useRef(null),target=useRef([50,50]);
 const {lang,t}=useI18n();
 const copy=galaxyCopy(lang);
 const [back,hint,open,paintLabel]=words[lang]||words.ru;
 const storage="deepstep.flight.v2."+JSON.stringify(viewer||null);
 const [log,set]=useState(()=>loadLog(storage)),[warning,warn]=useState(false);
 const [craft,model]=useState("scout"),[near,pick]=useState(-1),[panel,show]=useState("");
 const [home,switchMap]=useState(false),[minute,tick]=useState(()=>Math.floor(Date.now()/60000));
 const [warp,jump]=useState(null),[notice,say]=useState("");
 const [reduced,reduce]=useState(()=>reducedMotionQuery().matches);
 const still=log.still||reduced;
 const paint=paints.includes(log.paint)?log.paint:paints[0];
 function save(change){
  const next={...log,...change};
  set(next);
  try{localStorage.setItem(storage,JSON.stringify(next));warn(false)}catch{warn(true)}
 }
 useEffect(()=>{
  if(!viewer)return;
  const controller=new AbortController();
  api("/orbit/",{signal:controller.signal}).then(d=>model(d.ship)).catch(()=>{});
  return ()=>controller.abort();
 },[viewer]);
 useEffect(()=>{
  const pref=reducedMotionQuery();
  const update=()=>reduce(pref.matches);
  pref.addEventListener("change",update);
  const timer=setInterval(()=>tick(Math.floor(Date.now()/60000)),10000);
  return ()=>{clearInterval(timer);pref.removeEventListener("change",update)};
 },[]);
 const [sector,travel]=useState("");
 function portal(address){
   show("");
   jump({address,name:address?"Сектор "+address:"DeepStep",pos:[50,50]});
 }
 const worlds=useMemo(()=>home?personal(log.worlds):sector?sectorWorlds(sector):[
  ...systems.map((s,i)=>({...s,name:copy[s.title]||t(s.title),pos:coords[i],url:"/galaxy/"+s.id})),
  ...ports,...secrets.filter(s=>log.found.length>=s.need)
 ],[sector,home,log.worlds,log.found.length,copy,t]);
 const world=worlds[near];
 const {day,sky,hour}=climate(minute,Math.max(0,near),log.light,log.sky);
 const pos=useRef([50,50]),wake=useRef(()=>{});
 const blocked=!!panel||!!warp;
 useEffect(()=>{
  if(blocked)return;
  const box=field.current,held=new Set();
  let w,h,frame=0,last=0;
  function schedule(){if(!frame)frame=requestAnimationFrame(move)}
  function size(){w=box.clientWidth;h=box.clientHeight;schedule()}
  function move(now){
   frame=0;
   if(!w||!h)return;
   const dt=last?Math.min(40,now-last):16;
   last=now;
   const dest=target.current,p=pos.current;
   for(const code of held){
    const [dx,dy]=keys[code];
    dest[0]+=dx*dt*26/w;dest[1]+=dy*dt*26/h;
   }
   dest[0]=Math.min(94,Math.max(6,dest[0]));dest[1]=Math.min(93,Math.max(7,dest[1]));
   const dx=dest[0]-p[0],dy=dest[1]-p[1];
   const factor=still?1:1-Math.exp(-dt/105);
   p[0]+=dx*factor;p[1]+=dy*factor;
   if(Math.abs(dx)+Math.abs(dy)>.01)ship.current.style.setProperty("--yaw",Math.atan2(dy*h,dx*w)+"rad");
   ship.current.style.transform="translate3d("+p[0]*w/100+"px,"+p[1]*h/100+"px,0) rotate(var(--yaw,-.78rad))";
   let closest=-1,dist=Math.min(59,Math.max(24,Math.min(w,h)*.115));
   worlds.forEach(({pos:[x,y]},i)=>{
    const d=Math.hypot((p[0]-x)*w,(p[1]-y)*h)/100;
    if(d<dist){dist=d;closest=i}
   });
   pick(closest);
   if(held.size||Math.abs(dx)+Math.abs(dy)>.01)schedule();
   else last=0;
  }
  function down(e){
   if(blocked||!keys[e.code]||e.ctrlKey||e.altKey||e.metaKey||e.target.closest("input,select,textarea"))return;
   e.preventDefault();
   if(!held.size)target.current=[...pos.current];
   held.add(e.code);schedule();
  }
  const up=e=>held.delete(e.code),blur=()=>held.clear();
  wake.current=schedule;
  const observer=new ResizeObserver(size);observer.observe(box);size();
  window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",blur);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",blur)};
 },[worlds,blocked,still]);
 function fly(point){target.current=[...point];wake.current()}
 function steer(e){
  const b=field.current.getBoundingClientRect();
  fly([100*(e.clientX-b.left)/b.width,100*(e.clientY-b.top)/b.height]);
 }
 useEffect(()=>{
  if(!warp)return;
  const timer=setTimeout(()=>{
   if(warp.address!==undefined){travel(warp.address);switchMap(false)}
   pos.current=[...warp.pos];target.current=[...warp.pos];pick(-1);jump(null);
  },still?0:850);
  return ()=>clearTimeout(timer);
 },[warp,still]);
 function changeMap(){
  pos.current=[50,50];target.current=[50,50];pick(-1);travel("");switchMap(!home);show("");
 }
 function create(e){
  e.preventDefault();
  const form=new FormData(e.currentTarget),name=form.get("name").trim(),tone=Number(form.get("tone"));
  if(!name||log.worlds.some(w=>w.name.toLowerCase()===name.toLowerCase()))return say("Введи уникальное название");
  if(log.worlds.length>=3)return;
  save({worlds:[...log.worlds,{name,tone}]});say("");e.currentTarget.reset();
 }
 const menu=useRef(null);
 useEffect(()=>{
  if(panel)menu.current.showModal();else menu.current.close();
 },[panel]);
 return <main className="helm voyage15" style={{"--paint":paint}} data-day={day} data-still={still}>
 <header><Link to="/galaxy">← {back}</Link>
 <small>{day?"☀":"☾"} {hour}:00 · {weather[sky]}</small>
 <button className="nav15" onClick={()=>show("route")}>Маршрут</button></header>
 <section ref={field} inert={blocked} aria-label={home?"Моя система":"Карта полёта"}
 onPointerDown={e=>{if(e.target.closest("button"))return;e.currentTarget.setPointerCapture(e.pointerId);steer(e)}}
 onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))steer(e)}}>
 <div className={"sky15 sky15-"+sky} aria-hidden="true"/>
 {home&&<i className="star15"/>}
 {worlds.map((s,i)=><button key={s.id} data-port={!!s.port} aria-pressed={near===i} style={{left:s.pos[0]+"%",top:s.pos[1]+"%","--light":s.color,"--shade":s.deep}} onClick={()=>fly(s.pos)}>
 <span>{s.name}</span></button>)}
 <svg ref={ship} viewBox="0 0 80 60" aria-hidden="true"><Vessel kit={log.kit} craft={craft}/></svg>
 {!home&&<button className="hole17" aria-label="Чёрная дыра" onClick={()=>portal(String(BigInt(sector||0)+1n))}><span>{sector?"Сектор "+sector:"Врата"}</span></button>}
 </section>
 <footer aria-live="polite">
 {world?<><button onClick={()=>show(world.port?"route":"land")}>{world.port?"Стыковка":"Посадка"} · {world.name}</button>
 {world.url&&<Link to={world.url}>{open} →</Link>}</>:<small>{home?"Моя система · ":""}{hint}</small>}
 {sector&&<button onClick={()=>portal("")}>К галактике</button>}
 {home&&<button onClick={changeMap}>К галактике</button>}</footer>
 {warp&&<div className="warp15">Гиперпрыжок · {warp.name}</div>}
 <dialog ref={menu} className="log15" aria-label="Управление полётом" onCancel={()=>show("")}>
 <button className="exit15" aria-label="Закрыть" onClick={()=>show("")}>×</button>
 {warning&&<p role="alert">Прогресс доступен только до обновления страницы.</p>}
 {panel==="land"&&world?<Landing {...{world,index:near,log,save,day,still}} leave={()=>show("")}/>:panel==="route"?<>
 <h2>{world?.port?world.name:"Курс корабля"}</h2>
 <p>Исследовано объектов · {log.found.length}. Эхо откроется после 3 сканирований, Ирис — после 9.</p>
 {viewer?<button onClick={launch}>Совместный полёт и гонки</button>:<p>Для совместного полёта войди в аккаунт.</p>}
 <h3>Гиперпрыжок</h3>
 <div className="jump15">{worlds.map(s=><button key={s.id} onClick={()=>{show("");jump(s)}}>{s.name}</button>)}</div>
 <div className="portal17">
 <h3>{sector?"Сектор "+sector:"Чёрная дыра"}</h3>
 <p>Нажми на врата в центре карты для перехода в следующий сектор или введи адрес.</p>
 <form onSubmit={e=>{e.preventDefault();portal(e.currentTarget.elements.address.value)}}>
 <input name="address" aria-label="Номер сектора" inputMode="numeric" pattern="[1-9][0-9]*" required defaultValue={String(BigInt(sector||0)+1n)}/>
 <button>Перейти</button></form>
 {sector&&<button onClick={()=>portal("")}>Вернуться в DeepStep</button>}
 </div>
 <h3>Моя система · {log.worlds.length} / 3</h3>
 {world?.port?<>
 {log.worlds.length<3&&<form onSubmit={create}>
 <input name="name" maxLength={18} required placeholder="Название планеты" aria-label="Название планеты"/>
 <select name="tone" aria-label="Тип планеты">{palettes.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select>
 <button>Создать планету</button></form>}
 {notice&&<p>{notice}</p>}
 </>:<p>Для создания планет пристыкуйся к «Заре» или «Зениту».</p>}
 {log.worlds.length>0&&<button onClick={changeMap}>{home?"К галактике":"В свою систему"}</button>}
 <Workshop kit={log.kit} save={save}/>
 <h3>Условия полёта</h3>
 <p>В автоматическом режиме минута равна часу на планете.</p>
 <div className="jump15"><select aria-label="Освещение" value={log.light} onChange={e=>save({light:e.target.value})}><option value="auto">Смена дня и ночи</option><option value="day">День</option><option value="night">Ночь</option></select>
 <select aria-label="Погода" value={log.sky} onChange={e=>save({sky:e.target.value})}><option value="auto">Автопогода</option>{weather.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></div>
 <label><input type="checkbox" checked={still} disabled={reduced} onChange={e=>save({still:e.target.checked})}/> Без анимаций</label>
 <div className="jump15">{paints.map((p,i)=><button key={p} aria-label={paintLabel+" "+(i+1)} aria-pressed={paint===p} style={{color:p}} onClick={()=>save({paint:p})}>◆ {i+1}</button>)}</div>
 <small>Карта и открытия сохраняются в этом браузере.</small>
 </>:null}
 </dialog>
 </main>;
}
