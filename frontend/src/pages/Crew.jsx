import {useId,useState} from "react";
import {titles} from "./shipTitles";
import "./crew.css";

const labels={suit:"Космонавт",pet:"Питомцы",relic:"Артефакты",theme:"Темы",
 ice:"Лунный лёд",sunset:"Закат",nebula:"Туманность",jadeSuit:"Нефрит",
 spark:"Искра",fox:"Лисёнок",whale:"Китёнок",owl:"Сова",
 empty:"Без артефакта",shard:"Кристалл",prismCore:"Призма",nova:"Сверхновая",
 midnight:"Полночь",lagoon:"Лагуна",flare:"Протуберанец",violet:"Сирень"};
const shades={ice:"#a4dfff",sunset:"#ff9860",nebula:"#ce93ff",jadeSuit:"#57ecc2",spark:"#67f5d3",fox:"#ffac69",owl:"#ddaeff",whale:"#72cfff",shard:"#5ff9ff",prismCore:"#f88bff",nova:"#ffdb75",midnight:"#779bff",lagoon:"#48d7b3",flare:"#ff935b",violet:"#ce81fc"};
export function Portrait({gear}){
 const id=useId();
 const {suit,pet,relic,theme}=gear;
 const accent=shades[suit];
 return <div className="crew-portrait" style={{"--mist":shades[theme]}}>
 <svg viewBox="0 0 440 240" role="img" aria-label={[suit,pet,relic,theme].map(k=>labels[k]).join(", ")}>
 <defs><linearGradient id={id} x2=".8" y2="1"><stop stopColor="#fff"/><stop offset=".52" stopColor={accent}/><stop offset="1" stopColor="#4b547b"/></linearGradient>
 <linearGradient id={id+"v"} x2=".4" y2="1"><stop stopColor="#6388ac"/><stop offset=".5" stopColor="#1b244e"/><stop offset="1" stopColor="#080e2b"/></linearGradient></defs>
 <g stroke="var(--mist)" opacity=".45" fill="none"><ellipse cx="215" cy="211" rx="144" ry="19"/><ellipse cx="215" cy="211" rx="115" ry="13"/>
 <ellipse cx="211" cy="118" rx="199" ry="52" transform="rotate(-18 211 118)" strokeDasharray="5 6"/></g>
 {Array.from({length:36},(_,i)=><circle key={i} cx={(i*157)%433} cy={(i*i*71)%202} r={i%4===1?1.4:.7} fill="white" opacity=".65"/>)}
 <g className="crew-hero" fill={"url(#"+id+")"} stroke="#202843" strokeWidth="4">
 <rect x="112" y="93" width="112" height="83" rx="24" fill="#536889"/>
 <path d="M132 149L123 193Q110 214 151 208L168 169L180 205Q221 211 211 194L197 150Z"/>
 <rect x="128" y="94" width="80" height="77" rx="25"/>
 <path d="M134 114Q111 108 102 149Q104 169 122 155L135 138M202 115Q222 126 230 115L242 100Q265 106 249 132Q221 165 202 141"/>
 <rect x="146" y="126" width="43" height="27" rx="7" fill="#182949"/>
 <path stroke={accent} d="M153 135h28m-28 8h12"/>
 <rect x="103" y="54" width="129" height="43" rx="16"/>
 <rect x="113" y="18" width="109" height="97" rx="46"/>
 <rect x="124" y="36" width="88" height="64" rx="30" fill={"url(#"+id+"v)"}/>
 <path d="M136 63Q142 43 165 45" stroke="white" strokeLinecap="round" fill="none"/>
 <path d="M173 78l4-9 4 9 9 4-9 3-4 9-4-9-8-3Z" fill={accent} stroke="none"/></g>
 <g className="crew-buddy" fill={shades[pet]} stroke="#13203d" strokeWidth="3">
 {pet==="fox"&&<path d="M284 133L279 95L310 114L337 94L335 138Z"/>}
 {pet==="whale"&&<path d="M332 135Q360 146 358 119L379 110Q385 134 365 137Q369 162 330 159Z"/>}
 {pet==="spark"&&<path d="M285 130L258 116Q257 146 290 148M332 130L361 116Q356 147 330 147M310 118V98"/>}
 <ellipse cx="310" cy="143" rx="36" ry="32"/>
 {pet==="owl"&&<><circle cx="296" cy="138" r="14" fill="white"/><circle cx="324" cy="138" r="14" fill="white"/></>}
 <circle cx="296" cy="138" r="5" fill="#101931"/><circle cx="324" cy="138" r="5" fill="#101931"/>
 <path d="M302 151q8 10 16 0" fill="none"/></g>
 {relic!=="empty"&&<path className="crew-gem" fill={shades[relic]} stroke="white" d={relic==="nova"?"M256 35l5 16 16 5-16 6-5 17-6-17-16-6 16-5Z":relic==="shard"?"M256 32l12 20-12 28-12-28Z":"M256 32l20 32h-40Z"}/>}
 </svg>
 <div>{labels[suit]} · {labels[pet]} · {labels[relic]}</div></div>
}

export function Crew({data,update,busy}){
 const [tab,choose]=useState("suit"),[preview,view]=useState(null);
 const [friend,pick]=useState(""),[msg,say]=useState("");
 const item=preview||data.equipped[tab],price=data.gear[tab][item];
 const owned=!price||data.collection.includes(item);
 const recipient=data.contacts.find(c=>String(c.id)===friend);
 async function apply(gift){
  if(gift&&!window.confirm("Передать «"+labels[item]+"» игроку "+recipient.name+"? Предмет исчезнет из твоей коллекции."))return;
  const ok=await update({action:gift?"gift":"equip",item,friend:recipient?.id,version:data.version});
  if(ok)view(null);
  say(ok?(gift?"Подарок отправлен":"Выбор сохранён"):"Не удалось сохранить. Обнови паспорт и проверь, нет ли у друга этого предмета.");
 }
 return <section className="crew-box" id="crew">
 <h2>Экипаж · {data.balance} ✦</h2>
 {data.last_gift&&<p>Последний подарок от {data.last_gift.name} · {labels[data.last_gift.item]}</p>}
 <Portrait gear={{...data.equipped,[tab]:item}}/>
 <div className="crew-row">{Object.keys(data.gear).map(k=><button key={k} aria-pressed={k===tab} onClick={()=>{choose(k);view(null);say("")}}>{labels[k]}</button>)}</div>
 <div className="crew-options">{Object.entries(data.gear[tab]).map(([key,cost])=><button key={key} aria-pressed={key===item} onClick={()=>{view(key);say("")}}>
 <i style={{background:shades[key]||"#667"}}/>{labels[key]} · {data.equipped[tab]===key?"✓":!cost||data.collection.includes(key)?"В коллекции":cost+" ✦"}</button>)}</div>
 {item!==data.equipped[tab]&&<button className="crew-apply" disabled={busy||(!owned&&data.balance<price)} onClick={()=>apply(false)}>{owned?"Выбрать":price>data.balance?"Не хватает "+(price-data.balance)+" ✦":"Купить за "+price+" ✦"}</button>}
 {owned&&price>0&&<div className="crew-row">{data.contacts.length?<><select value={friend} aria-label="Друг" onChange={e=>pick(e.target.value)}><option value="">Выбери друга</option>{data.contacts.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
 <button disabled={!recipient||busy} onClick={()=>apply(true)}>Подарить · {labels[item]}</button></>:<p>Добавь друга, чтобы передавать предметы.</p>}</div>}
 <p role="status">{msg}</p>
 </section>
}

const hulls={
 scout:[78,55,"#6cf4df"],swift:[94,42,"#7bd7ff"],falcon:[76,82,"#ffa26c"],eclipse:[68,95,"#ba83ff"],
 mirage:[98,57,"#9baaff"],atlas:[74,90,"#9ff4b2"],comet:[103,39,"#ff8767"],zenith:[90,86,"#ffdb74"]
};
export function Garage({ship}){
 const [angle,turn]=useState(30),[tilt,pitch]=useState(30);
 const [length,width,color]=hulls[ship]||hulls.scout;
 const t=angle*Math.PI/180,b=tilt*Math.PI/180;
 const faces=[];
 function mesh(points,triangles,paint){
  const vertices=points.map(([x,y,z])=>{
   const u=x*Math.cos(t)-z*Math.sin(t),v=x*Math.sin(t)+z*Math.cos(t);
   const depth=v*Math.cos(b)+y*Math.sin(b),scale=1.45*480/(480-depth);
   return [220+u*scale,142+(v*Math.sin(b)-y*Math.cos(b))*scale,depth];
  });
  for(const [a,d,c,k] of triangles){
   const pts=[vertices[a],vertices[d],vertices[c]];
   faces.push({z:pts.reduce((sum,p)=>sum+p[2],0),points:pts.map(p=>p.slice(0,2).join(",")).join(" "),fill:paint[k]});
  }
 }
 const shell=["#dceafa","#8da2cb","#3e526e",color];
 const tris=[[0,1,2,0],[0,2,3,1],[0,3,4,2],[0,4,1,2],[5,2,1,3],[5,3,2,1],[5,4,3,2],[5,1,4,2]];
 for(const side of [-1,1]){
  const w=side*width;
  mesh([[34,0,side*6],[-54,6,w],[-38,9,w*.45],[-41,-3,side*8],[-46,-6,w*.6],[-66,4,w*.8]],tris,shell);
  mesh([[-8,6,w*.52],[-60,4,w*.52-7],[-60,13,w*.52],[-60,4,w*.52+7],[-60,-3,w*.52],[-77,5,w*.52]],tris,[color,"#8d96c2","#283150",color]);
 }
 mesh([[length,0,0],[-35,0,-19],[-23,22,0],[-35,0,19],[-38,-16,0],[-64,3,0]],tris,shell);
 mesh([[length*.53,10,0],[-10,18,-11],[-8,31,0],[-10,18,11],[-7,11,0],[-28,17,0]],tris,["#8ddcff","#18294d","#304360",color]);
 return <div className="crew-garage">
 <strong>3D-гараж · {titles[ship]}</strong>
 <svg viewBox="0 0 440 284" aria-label="Поверни корабль" onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e=>{
 if(e.currentTarget.hasPointerCapture(e.pointerId)){turn(a=>(a+Math.round(e.movementX)+360)%360);pitch(a=>Math.max(-80,Math.min(80,a-Math.round(e.movementY))))}
 }}>
 {[42,57,69].map(r=><ellipse key={r} cx="220" cy="201" rx={r*2.5} ry={r} fill="none" stroke={color} opacity=".3"/>)}
 {faces.sort((a,b)=>a.z-b.z).map((f,i)=><polygon key={i} points={f.points} fill={f.fill} stroke="#182544" strokeWidth=".8"/>)}</svg>
 <label>Поворот<input type="range" min="0" max="360" value={angle} onChange={e=>turn(+e.target.value)}/></label>
 <label>Наклон<input type="range" min="-80" max="80" value={tilt} onChange={e=>pitch(+e.target.value)}/></label>
 </div>
}
