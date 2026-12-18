import Descent from "./Descent";
import {Explorer,Walk} from "./Walk";
import {useState} from "react";
import {sites} from "./flightWorlds";

function Landmark({kind}){
 switch(kind%5){
 case 0:return <g><path d="M-36 0V-65L0-88 36-65V0Z"/><path stroke="var(--sun)" strokeWidth="5" d="M-25-6V-55M-8-6V-55M9-6V-55M26-6V-55"/></g>;
 case 1:return <g><path d="M-38 0V-29A38 38 0 0 1 38-29V0Z"/><path stroke="var(--sun)" strokeWidth="7" d="M-31-28H31M0-66V-28"/></g>;
 case 2:return <g><path d="M-34 0L-12-63 0-106 13-64 34 0Z"/><path fill="var(--sun)" d="M0-88L8-53 0-14-8-53Z"/></g>;
 case 3:return <g><path d="M-25 0L-4-88H4L25 0Z"/><path fill="var(--sun)" d="M-38-93Q0-34 38-93Q2-78-38-93"/><circle cy="-99" r="6" fill="white"/></g>;
 default:return <g><path d="M-40 0V-90H-24V-73H-8V-90H8V-73H24V-90H40V0Z"/><path fill="var(--sun)" d="M-10 0V-27Q0-47 10-27V0Z"/></g>;
 }
}
export default function Landing({world,index,log,save,leave,day,still}){
 const [descending,finish]=useState(!still);
 const [walking,walk]=useState(false);
 const [position,place]=useState(0);
 const places=world.relic?["Разбитый зонд","Руины храма","Звёздный архив"]:sites[world.id]||["Место посадки","Минеральная гряда","База колонистов"];
 const [stop,move]=useState(0);
 const [error,wrong]=useState(false);
 const relic=world.relic;
 const code=world.id+"-"+stop;
 const done=log.found.includes(code);
 if(descending&&!still)return <Descent {...{world,day,finish}}/>;
 const offset=walking?position:stop;
 return <div className="surface15" data-walk={walking} style={{"--sun":world.color,"--rock":world.deep}}>
 <div className="land-art">
 <svg viewBox="0 0 720 350" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <defs><linearGradient id="terrainSky" x2="0" y2="1"><stop stopColor={day?world.deep:"#040b22"}/><stop offset=".78" stopColor={day?world.color:world.deep}/></linearGradient></defs>
 <path fill="url(#terrainSky)" d="M0 0H720V350H0Z"/>
 <circle cx="460" cy="91" r="43" fill={day?"#fff3c8":"#d6e3ff"}/><circle cx="460" cy="91" r="64" fill="white" opacity=".12"/>
 <g className="land-back" style={{transform:"translateX("+(-offset*48)+"px)"}}>
 {Array.from({length:18},(_,i)=><path key={i} fill="#182041" opacity=".55" d={"M"+(i*58-135)+" 253l105 -"+(62+(i*53)%110)+" 95 175Z"}/>)}</g>
 <path d="M0 231Q145 208 308 244T720 219V350H0Z" fill="var(--rock)"/>
 <g className="land-sites" style={{transform:"translateX("+(-offset*270)+"px)"}} fill="#10172d" stroke="var(--sun)" strokeWidth="2">
 {places.map((p,i)=><g key={p} transform={"translate("+(360+i*270)+" 239)"}><Landmark kind={index+i}/><circle cy="-120" r="6" fill={log.found.includes(world.id+"-"+i)?"#8affce":"#ffcf7b"}/></g>)}</g>
 <path fill="#101428" d="M0 251Q230 286 470 254T720 248V350H0Z"/>
 <path d="M0 295Q290 280 720 303" stroke="var(--sun)" opacity=".4" strokeDasharray="10 22" strokeWidth="3"/>
 {walking&&<g transform={"translate("+(495-position*270)+" 209)"} fill={log.stable?.includes(world.id)?"#68ffcc":"#d580ff"}>
 <circle r="34" opacity=".2"/><ellipse rx="33" ry="12" transform="rotate(-32)" fill="none" stroke="white" strokeWidth="2"/><path d="M0-23L12 0 0 23-12 0Z"/></g>}
 {walking?<Explorer x={360}/>:<g transform="translate(327 279)" fill="var(--sun)"><path d="M0 0V-17H17L28-34H49L58-17H72V0Z"/><path fill="#30486c" d="M24-18L32-30H46L52-18Z"/>{[10,36,62].map(x=><circle key={x} cx={x} r="9" stroke="#95a1bf" strokeWidth="4" fill="#080c1a"/>)}</g>
 }
 </svg></div>
 {walking?<Walk {...{position,move:place,still,world,log,save}} exit={()=>{move(Math.round(position));walk(false)}}/>:(
 <div className="land-controls">
 <small>{world.name} · {stop+1} / 3</small><h2>{places[stop]}</h2>
 <div><button aria-label="Назад" disabled={!stop} onClick={()=>move(stop-1)}>←</button>
 <button className="scan15" disabled={done} onClick={()=>save({found:[...log.found,code]})}>{done?"Исследовано ✓":"Сканировать"}</button>
 <button aria-label="Дальше" disabled={stop===2} onClick={()=>move(stop+1)}>→</button></div>
 {relic&&stop===2&&(log.decoded?.includes(world.id)?<p>{relic.message}</p>:!places.every((_,i)=>log.found.includes(world.id+"-"+i))?<p>Просканируй все три объекта для доступа к архиву.</p>:<form onSubmit={e=>{
 e.preventDefault();
 if(Number(e.currentTarget.elements.keycode.value)!==relic.first+3*relic.step)return wrong(true);
 save({decoded:[...(log.decoded||[]),world.id]});
 }}>
 <label>Продолжи ряд с равным шагом · {relic.first}, {relic.first+relic.step}, {relic.first+2*relic.step}, ?
 <input required inputMode="numeric" name="keycode" aria-label="Код архива"/></label>
 <button>Расшифровать</button>{error&&<small role="alert">Проверь разницу между числами.</small>}</form>)}
 <div><button onClick={()=>{place(stop);walk(true)}}>Выйти в скафандре</button></div>
 <button onClick={leave}>Взлететь ↑</button>
 </div>)}</div>
}
