import {useRef,useState} from "react";
import {Link} from "react-router-dom";
import LearningIcon from "../components/LearningIcon";
import {useI18n} from "../context/useI18n";
import {galaxyCopy,systems,markGalaxySeen} from "./galaxyData";
import {planetIndex} from "./orbitCatalog";
import "./planetFinder.css";

const tags={
 "/orbit#crew":"космонавт питомцы артефакты гараж подарки коллекции темы магазин",
 "/sandbox":"код программирование python javascript c++ rust go html css sql",
 "/materials":"презентация конспект голос слайды видео",
 "/company":"IT sprint scrum kanban",
 "/career":"собеседование профессия портфолио проект код",
 "/academy":"нтц расписание контрольная экзамен устный счёт библиотека",
 "/groups":"чаты голосовые комнаты доска группа", "/clans":"голосовые комнаты клан",
 "/orbit":"паспорт магазин корабль планета", "/flight":"корабль полет",
 "/games/chess":"реванш шахматы chess бот разбор", "/subjects?tab=5":"география карта земля",
 "/subjects?tab=4":"историческая карта шкала история", "/subjects?tab=9":"орбиты астрономия планеты", "/subjects?tab=10":"физика ускорение сила масса", "/subjects?tab=11":"бюджет деньги накопления", "/subjects?tab=14":"астрономия луна фазы",
 "/subjects?tab=0":"химия элементы", "/subjects?tab=7":"пианино ноты музыка",
 "/assistant":"луми gemini чат ai", "/dev-lab":"git linux docker",
};
const normalize=s=>s.toLowerCase().replaceAll("ё","е").trim();
export default function PlanetFinder({inline=false}){
 const {lang,t}=useI18n();
 const copy=galaxyCopy(lang);
 const label=k=>copy[k]||t(k);
 const [query,write]=useState(""),[filter,pick]=useState("");
 const dialog=useRef(null),input=useRef(null),first=useRef(null);
 const term=normalize(query);
 const results=planetIndex.filter(({system})=>!filter||system.id===filter).map(({system,item})=>{
  const [url,key,, ,hint]=item;
  const title=label(key);
  const text=normalize([title,label(system.title),tags[url],hint&&label(hint),url].join(" "));
  return {system,item,title,text,rank:normalize(title).startsWith(term)?0:1};
 }).filter(({text})=>term.split(/\s+/).every(word=>text.includes(word))).sort((a,b)=>a.rank-b.rank);
 function reset(){pick("");write("")}
 const body=<div className="planet-finder">
  <div className="pf-bar"><LearningIcon name="search" bare/>
   <input ref={input} type="search" aria-label={t("orbit.find")} placeholder={t("orbit.find")} value={query} onChange={e=>write(e.target.value)} onKeyDown={e=>{
     if(e.key==="Enter"&&!e.nativeEvent.isComposing)first.current?.click();
     if(e.key==="Escape"&&inline)reset();
   }}/>
   {(filter||query)&&<button type="button" onClick={reset}>{t("orbit.reset")}</button>}
   {!inline&&<button type="button" onClick={()=>dialog.current.close()} aria-label={copy.close}>✕</button>}
  </div>
  {(!inline||term||filter)&&<>
   <div className="pf-filters">{systems.map(s=><button type="button" key={s.id} aria-pressed={filter===s.id} onClick={()=>pick(filter===s.id?"":s.id)}>{label(s.title)}</button>)}</div>
   <div className="pf-list">{results.map(({system,item:[url,,icon],title},i)=>
    <Link key={url} ref={i===0?first:null} to={url} style={{"--planet-color":system.color}} onClick={()=>{markGalaxySeen();dialog.current?.close();reset()}}>
     <LearningIcon name={icon} bare/><span>{title}<small>{label(system.title)}</small></span>
    </Link>)}</div>
   {!results.length&&<p role="status">{t("quick.empty")}</p>}
  </>}
 </div>;
 if(inline)return body;
 return <><button className="galaxy-control pf-open" type="button" aria-label={t("orbit.find")} title={t("orbit.find")} onClick={()=>{dialog.current.showModal();input.current.focus()}}><LearningIcon name="search" bare/><b>{t("orbit.search")}</b></button>
 <dialog className="pf-dialog" ref={dialog} aria-label={t("orbit.find")} onClose={reset} onClick={e=>{if(e.target===e.currentTarget)dialog.current.close()}}>{body}</dialog></>;
}
