import {useEffect,useMemo,useState} from "react";
import {Link} from "react-router-dom";
import {positions,events,crossings,objects} from "./ephemeris57";
import Dome from "./Dome57";
import catalog from "./sky57.json";
import credits from "./sky57.txt?raw";
import "./planetarium.css";

const places={"Душанбе":[38.56,68.77],"Худжанд":[40.28,69.62],"Бохтар":[37.84,68.78],"Куляб":[37.91,69.78],"Хорог":[37.49,71.55],"Ташкент":[41.31,69.28],"Москва":[55.75,37.62],"Сидней":[-33.87,151.21]};
const local=d=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
const fmt=d=>d?.toLocaleString("ru-RU",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})||"—";
const round=x=>Number(x.toFixed(1));
const groups=Object.entries(catalog.groups).sort((a,b)=>a[1].localeCompare(b[1],"ru"));

const directions=["С","СВ","В","ЮВ","Ю","ЮЗ","З","СЗ"];

function buildSky(date,lat,lon){
 const {project,planets}=positions(date,lat,lon);
 const stars=catalog.stars.map(([ra,dec,mag,bv,name,id])=>({...project(ra,dec),mag,bv,name,id}));
 const paths={},centers={};
 for(const [id,lines] of Object.entries(catalog.lines)){
  paths[id]=lines.map(line=>line.map(([ra,dec])=>project(ra,dec)));
  const visible=paths[id].flat().filter(p=>p.alt>=0);
  if(visible.length)centers[id]={...visible.sort((a,b)=>b.alt-a.alt)[0],name:catalog.groups[id],id};
 }
 return {paths,centers,objects:[...stars,...planets],planets};
}

export default function Planetarium({choose}){
 const [place,setPlace]=useState("Душанбе"),[coords,locate]=useState(places.Душанбе);
 const [lat,lon]=coords;
 const [date,set]=useState(()=>new Date()),[live,auto]=useState(true),[notice,warn]=useState("");
 const [group,highlight]=useState(""),[id,target]=useState("Moon"),[zoom,scale]=useState(1);
 const [lines,connect]=useState(true),[labels,show]=useState(true),[query,search]=useState("");
 const [month,season]=useState(()=>new Date().toISOString().slice(0,7));
 useEffect(()=>{
  if(!live)return;
  const timer=setInterval(()=>set(new Date()),30000);
  return ()=>clearInterval(timer);
 },[live]);
 const sky=useMemo(()=>buildSky(date,lat,lon),[date,lat,lon]);
 const obj=group?sky.centers[group]:sky.objects.find(p=>p.id===id);
 const list=useMemo(()=>events(+month.slice(0,4),+month.slice(5)-1),[month]);
 const times=useMemo(()=>!group&&objects[id]?crossings(date,lat,lon,id):null,[date,lat,lon,id,group]);
 const above=obj?.alt>=0;
 const needle=query.trim().toLowerCase().replaceAll("ё","е");
 const options=sky.objects.filter(p=>p.name||needle||p.id===id).filter(p=>(p.name+" HIP "+p.id).toLowerCase().replaceAll("ё","е").includes(needle)).sort((a,b)=>a.name.localeCompare(b.name,"ru"));
 function select(key){target(key);highlight("");search("")}
 function change(d){
  if(!Number.isFinite(+d)||d.getFullYear()<1900||d.getFullYear()>2100)return;
  auto(false);set(d);season(d.toISOString().slice(0,7));
 }
 function geo(){
  if(!navigator.geolocation){warn("Геолокация недоступна. Укажи координаты вручную.");return}
  warn("Определяем место…");
  navigator.geolocation.getCurrentPosition(p=>{
   locate([p.coords.latitude,p.coords.longitude].map(x=>+x.toFixed(3)));setPlace("Моё место");warn("");
  },()=>warn("Нет доступа к геолокации. Выбери город или укажи координаты."),{timeout:10000});
 }
 function shift(n){
  const d=new Date(month+"-01T00:00Z");
  d.setUTCMonth(d.getUTCMonth()+n);
  if(d.getUTCFullYear()>=1900&&d.getUTCFullYear()<=2100)season(d.toISOString().slice(0,7));
 }
 return <div className="sky57">
 <div className="fields57">
 <label>Место наблюдения<select value={place} onChange={e=>{const v=e.target.value;setPlace(v);if(places[v])locate(places[v]);warn("")}}>
 {Object.keys(places).map(k=><option key={k}>{k}</option>)}<option>Вручную</option>{place==="Моё место"&&<option>Моё место</option>}</select></label>
 <button onClick={geo}>◎ Моё место</button>
 <label>Время устройства<input type="datetime-local" min="1900-01-01T00:00" max="2100-12-31T23:59" value={local(date)} onChange={e=>{if(e.target.value)change(new Date(e.target.value))}}/></label>
 </div>
 {place==="Вручную"&&<form className="fields57" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);locate([+f.get("lat"),+f.get("lon")]);warn("")}}>
 <label>Широта °<input name="lat" required type="number" min="-90" max="90" step="any" defaultValue={lat}/></label>
 <label>Долгота °<input name="lon" required type="number" min="-180" max="180" step="any" defaultValue={lon}/></label><button>Применить</button></form>}
 {notice&&<p role="status">{notice}</p>}
 <nav><button onClick={()=>change(new Date(+date-3600000))}>−1 ч</button>
 <button aria-pressed={live} onClick={()=>{const t=new Date();set(t);auto(true);season(t.toISOString().slice(0,7))}}>Сейчас</button>
 <button onClick={()=>change(new Date(+date+3600000))}>+1 ч</button>
 <button aria-pressed={lines} onClick={()=>connect(!lines)}>Линии</button>
 <button aria-pressed={labels} onClick={()=>show(!labels)}>Подписи</button></nav>
 <div className="split56">
 <article className="chart57">
 <small>{place} · {lat}° / {lon}°</small>
 <Dome sky={sky} target={obj} group={group} zoom={above?zoom:1} lines={lines} labels={labels} select={select}/>
 <nav>{[1,2,5,10].map(k=><button key={k} data-zoom={k} disabled={!above&&k>1} aria-pressed={(above?zoom:1)===k} onClick={()=>scale(k)}>{k===1?"Всё небо":k+"×"}</button>)}</nav>
 <p>{sky.planets[0].alt>0?"Солнце над горизонтом. Звёзды показаны для обучения.":sky.planets[0].alt>-18?"Сумерки. Слабые звёзды могут быть не видны.":"Астрономическая ночь."} В центре общего вида — зенит, по краям — горизонт. Восток слева, как при взгляде вверх.</p>
 </article>
 <article><small>ВИРТУАЛЬНЫЙ ТЕЛЕСКОП</small>
 <h2>{group?catalog.groups[group]:obj?.name||"HIP "+id}</h2>
 <p data-alt>{above?"Над горизонтом":"За горизонтом"}{group&&above?" · ориентир по верхней звезде фигуры":""}</p>
 {obj&&<dl><div><dt>Высота</dt><dd>{round(obj.alt)}°</dd></div><div><dt>Азимут от севера</dt><dd>{round(obj.az)}° · {directions[Math.round(obj.az/45)%8]}</dd></div>
 {obj.mag!==undefined&&<div><dt>Звёздная величина</dt><dd>{obj.mag}</dd></div>}
 {times&&<><div><dt>Восход за 24 ч</dt><dd>{fmt(times[0])}</dd></div><div><dt>Заход за 24 ч</dt><dd>{fmt(times[1])}</dd></div></>}
 </dl>}
 <label>Найти звезду или планету<input type="search" placeholder="Сириус, Марс, HIP 11767" value={query} onChange={e=>search(e.target.value)}/></label>
 <select aria-label="Объект" value={group||query?"":id} onChange={e=>select(e.target.value)}>
 <option value="" disabled>{options.length?"Выбери объект":"Ничего не найдено"}</option>
 {options.map(p=><option key={p.id} value={p.id}>{p.name||"HIP "+p.id} · {round(p.alt)}°</option>)}</select>
 <label>Созвездия · {groups.length}<select aria-label="Созвездие" value={group} onChange={e=>{highlight(e.target.value);scale(1)}}>
 <option value="">Все созвездия</option>{groups.map(([k,v])=><option key={k} value={k}>{v}{sky.centers[k]?" ↑":""}</option>)}</select></label>
 <p>↑ Видна хотя бы одна вершина рисунка. Выбери точку на карте или объект в списке, затем увеличь участок неба.</p>
 {!group&&objects[id]&&<Link to="#atlas" onClick={()=>choose(["Sun","Mercury","Venus","Earth","Mars","Jupiter","Saturn","Uranus","Neptune","Moon"].indexOf(id))}>Открыть в 3D →</Link>}
 </article></div>
 <article><h2>Календарь неба</h2>
 <nav><button aria-label="Предыдущий месяц" onClick={()=>shift(-1)}>←</button><input aria-label="Месяц по UTC" type="month" min="1900-01" max="2100-12" value={month} onChange={e=>{if(/^\d{4}-(0[1-9]|1[012])$/.test(e.target.value)&&e.target.validity.valid)season(e.target.value)}}/><button aria-label="Следующий месяц" onClick={()=>shift(1)}>→</button></nav>
 <p>Месяц по UTC. Время событий и карты по устройству · {Intl.DateTimeFormat().resolvedOptions().timeZone}. Затмения указаны для Земли в целом. Местная видимость зависит от зоны затмения.</p>
 {list.map(e=><button className="event57" key={+e.date} onClick={()=>{change(e.date);select(e.name.includes("солнечное")||e.name.includes("солнцестояние")||e.name.includes("равноденствие")?"Sun":"Moon");scale(1);document.querySelector(".chart57")?.scrollIntoView({block:"center"})}}><span>{fmt(e.date)}</span>{e.name} ↗</button>)}
 </article>
 <details><summary>Источники и точность</summary><p>Координаты рассчитываются на устройстве. Карта показывает геометрический горизонт без рельефа и погоды. Каталог J2000 без собственного движения звёзд. Линии созвездий условны. Увеличение меняет масштаб карты. Геолокация не отправляется на сервер DeepStep.</p><pre>{credits}</pre></details>
 </div>
}
