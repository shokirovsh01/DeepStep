import {useState} from "react";
import "./architect.css";

export const land={
 isles:["Архипелаг","#32cdb4","#145083"],
 ice:["Ледники","#baf4ff","#405095"],
 sand:["Дюны","#ffd189","#a14832"],
 lava:["Вулканы","#624377","#ff6141"]
};
const tools=["Стереть","Дом","Башня","Купол","Парк","Канал","Дорога"];
const initial={world:"Новая Земля",city:"Рассвет",terrain:"isles",night:false,
 tiles:[0,4,2,4,0,4,1,6,3,4,6,6,6,6,6,0,3,6,1,4,5,5,5,5,5]};
export function Surface({design}){
 const [,ground,sea]=land[design.terrain];
 return <svg viewBox="0 0 200 200" aria-hidden="true">
   <rect width="200" height="200" fill={sea}/>
   <path fill={ground} d="M0 0H142L126 25 88 28 63 57 71 78 49 99 19 72 0 89ZM200 32L156 41 137 69 117 72 100 107 126 128 120 151 156 183 195 159ZM14 128L66 115 78 144 48 189 6 173Z"/>
   <path fill="none" stroke="#ffffff66" strokeWidth="6" d="M0 55Q76 81 168 8M20 162Q82 119 200 128M86 84L116 74"/>
   {design.night&&<rect width="200" height="200" fill="#080e36aa"/>}
   {design.tiles.map((t,i)=>t>0&&t<4&&<circle key={i} cx={109+i%5*6} cy={89+Math.floor(i/5)*6} r="2" fill="#fff49e"/>)}
 </svg>
}
function Block({t,light}){
 if(t===4)return <g><path stroke="#503039" strokeWidth="4" d="M0 0V-18"/><path fill="#3beeab" d="M-10 -7L0 -34 10 -7 0 -3Z"/><path fill="#148d83" d="M0 -34L10 -7 0 -3Z"/></g>;
 if(t===3)return <g><ellipse rx="15" ry="6" fill="#182b59"/><path fill="#62deff" stroke="#defaff" d="M-14 0A14 16 0 0 1 14 0Q0 7 -14 0Z"/><path fill="#13619d" d="M2 -15Q15 -13 14 0L5 3Z"/></g>;
 if(t===5||t===6)return <path stroke={t===5?"#8cf6ff":"#ffdb91"} strokeDasharray="5 3" d="M-14 -7L14 7M-14 7L14 -7"/>;
 if(!t)return null;
 const h=t===1?17:38;
 return <g transform={"translate(0,"+-h+")"}>
   <path fill="#809dda" d={`M-12 0L0 6V${h+6}L-12 ${h}Z`}/>
   <path fill="#354370" d={`M12 0L0 6V${h+6}L12 ${h}Z`}/>
   <path fill={t===1?"#ffab89":"#d2e7ff"} d="M-12 0L0 -6 12 0 0 6Z"/>
   {Array.from({length:t===1?2:5},(_,i)=><path key={i} stroke={light} strokeWidth="2.5" transform={"translate(0,"+i*7+")"} d="M-10 6L-3 9M3 9L10 6"/>)}
 </g>
}
export default function Architect({data,busy,update}){
 const [draft,set]=useState(null),[tool,pick]=useState(1),[undo,stack]=useState([]),[msg,say]=useState("");
 const d=draft||data.design||initial;
 const [label]=land[d.terrain];
 const editing=!!draft;
 function change(p){set({...d,...p});say("")}
 function paint(i){
   if(!editing||busy||d.tiles[i]===tool)return;
   stack([...undo.slice(-49),d.tiles]);
   change({tiles:d.tiles.map((t,k)=>i===k?tool:t)});
 }
 function close(){set(null);stack([]);say("")}
 if(!update&&!data.design)return null;
 return <section id="architect" className="arch43" data-night={d.night}>
  <small>{data.design||editing?"ПЛАНЕТА":"ПРИМЕР ПЛАНЕТЫ"} · {d.world}</small>
  <h2>{d.city}</h2>
  <p>{label} · {d.night?"Ночь":"День"} · Застроено {d.tiles.filter(Boolean).length} из 25</p>
  {editing&&<fieldset disabled={busy}>
   {["world","city"].map(k=><label key={k}>{k==="world"?"Планета":"Город"}<input maxLength={28} value={d[k]} onChange={e=>change({[k]:e.target.value})}/></label>)}
   <label>Рельеф<select value={d.terrain} onChange={e=>change({terrain:e.target.value})}>{Object.entries(land).map(([k,v])=><option key={k} value={k}>{v[0]}</option>)}</select></label>
   <button aria-pressed={d.night} onClick={()=>change({night:!d.night})}>☾ Ночь</button>
  </fieldset>}
  <District d={d} editing={editing} paint={paint}/>
  {editing?<fieldset disabled={busy}>
   <legend>Выбери инструмент и нажми на участок</legend>
   {tools.map((s,i)=><button key={s} aria-pressed={tool===i} onClick={()=>pick(i)}>{s}</button>)}
   <button disabled={!undo.length} onClick={()=>{change({tiles:undo.at(-1)});stack(undo.slice(0,-1))}}>↶ Шаг назад</button>
   <button onClick={()=>{stack([...undo.slice(-49),d.tiles]);change({tiles:Array(25).fill(0)})}}>Очистить</button>
   <button onClick={close}>Отмена</button>
   <button className="save43" disabled={!d.world.trim()||!d.city.trim()} onClick={async()=>{
     if(await update({action:"design",design:d,revision:data.design_revision})){close();say("Город сохранён и виден друзьям")}
     else say("Не удалось сохранить. Если город изменён на другом устройстве, обнови страницу.")
   }}>{busy?"Сохраняем…":"Сохранить город"}</button>
  </fieldset>:update&&<button className="save43" disabled={busy} onClick={()=>change({})}>{data.design?"Изменить планету и город":"Создать планету и город"}</button>}
  <div role="status">{msg}</div>
 </section>
}

export function District({d,editing=false,paint=()=>{}}){
 const ground=land[d.terrain][1];
 return (  <svg className="district43" viewBox="0 0 224 166" aria-label="План города">
   <path fill="#101933" d="M2 100L112 45 222 100V110L112 165 2 110Z"/>
   {d.tiles.map((t,i)=>{
    const x=i%5,y=Math.floor(i/5);
    const name=String.fromCharCode(65+x)+(y+1)+" · "+(tools[t]&&t?tools[t]:"Свободно");
    return <g key={i} transform={`translate(${112+22*(x-y)} ${56+11*(x+y)})`}
     role={editing?"button":"img"} aria-label={name} tabIndex={editing?0:undefined}
     onClick={()=>paint(i)} onKeyDown={e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();paint(i)}}}>
     <title>{name}</title>
     <path className="plot43" stroke="#172754" strokeWidth=".65" fill={t===5?"#2286df":t===6?"#394567":ground} d="M-22 0L0 -11 22 0 0 11Z"/>
     <g pointerEvents="none"><Block t={t} light={d.night?"#ffe381":"#c5efff"}/></g>
    </g>
   })}
  </svg>);
}
