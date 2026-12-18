import {defaults,read,usePrefs} from "./usePrefs";
import Appearance from "./Appearance";
import {useEffect,useRef,useState} from "react";
import {Link,useNavigate} from "react-router-dom";

import {api} from "../api/client";
import "./personal.css";

const destinations=[
 ["/dashboard","Обзор","⌂"],["/learning-paths","Уроки","✎"],["/daily","Задание дня","☀"],
 ["/sandbox","Песочница","</>"],["/subjects","Предметы","⚛"],["/games","Игры","♞"],
 ["/social","Сообщество","◎"],["/assistant","Помощник","✦"],["/study-journal","Журнал","▤"],
 ["/profile","Профиль","◉"],["/galaxy","Галактика","✧"],["/personal","Настройки","⚙"]
];
let audio;
function tone(sound){
 if(!sound)return;
 try{
  audio??=new AudioContext();
  if(audio.state==="suspended")audio.resume().catch(()=>{});
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
  o.frequency.value=sound==="glass"?880:330;
  o.frequency.exponentialRampToValueAtTime(sound==="glass"?1320:440,t+.09);
  g.gain.setValueAtTime(.035,t);g.gain.exponentialRampToValueAtTime(.0001,t+.16);
  o.connect(g).connect(audio.destination);o.start();o.stop(t+.17);
 }catch{/* Sound is optional. */}
}
function Speech(){
 const go=useNavigate(),active=useRef(null);
 const [msg,say]=useState("");
 const SpeechAPI=window.SpeechRecognition||window.webkitSpeechRecognition;
 useEffect(()=>()=>{if(active.current){active.current.onresult=null;active.current.abort()}},[]);
 function listen(){
  if(active.current){active.current.abort();return}
  const engine=new SpeechAPI();
  active.current=engine;engine.lang="ru-RU";
  engine.onresult=e=>{
   const word=e.results[0][0].transcript.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/^открой /,"");
   const target=destinations.find(([,s])=>s.toLowerCase()===word);
   say(target?"":"Не распознано · "+word);
   if(target)go(target[0]);
  };
  engine.onend=()=>{active.current=null;say(s=>s==="Слушаю…"?"":s)};
  engine.onerror=e=>say(e.error==="aborted"?"":"Микрофон или распознавание недоступны.");
  try{say("Слушаю…");engine.start()}catch{active.current=null;say("Не удалось начать запись.")}
 }
 return SpeechAPI?<><button onClick={listen}>◉ {msg==="Слушаю…"?"Остановить":"Голосовая команда"}</button><span role="status">{msg}</span></>:<small>Распознавание речи недоступно в этом браузере.</small>;
}
function Links({prefs,close}){
 return <div className="short24">{prefs.links.map((index,i)=>{
 const [url,label,icon]=destinations[index];
 return <Link key={i} to={url} onClick={close}><b>{icon}</b>{label}<small>Alt + {prefs.keys[i].toUpperCase()}</small></Link>;
 })}</div>;
}
export function Controls(){
 const {prefs,user}=usePrefs(),go=useNavigate();
 const [open,set]=useState(false);
 const {reading,compact,hand,sound}=prefs;
 const bindings=JSON.stringify([prefs.links,prefs.keys]);
 useEffect(()=>{
  const html=document.documentElement;
  html.classList.toggle("read24",reading);html.classList.toggle("compact24",compact);
  const [links,keys]=JSON.parse(bindings);
  function press(e){
   if(e.key==="Escape")set(false);
   if(!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.target.closest("input,textarea,select,[contenteditable=true],dialog"))return;
   const i=keys.indexOf(e.code.replace(/^(Key|Digit)/,"").toLowerCase());
   if(i<0)return;
   e.preventDefault();tone(sound);go(destinations[links[i]][0]);set(false);
  }
  const play=e=>{if(e.target.closest("a[href]"))tone(sound)};
  window.addEventListener("keydown",press);document.addEventListener("click",play);
  return ()=>{window.removeEventListener("keydown",press);document.removeEventListener("click",play)};
 },[reading,compact,bindings,go,sound]);
 useEffect(()=>{
  const username=user?.username;
  if(!username)return;
  const key="deepstep-lessons:"+username,bookmark=key+":last";
  const c=new AbortController();
  let busy=false,again=false;
  async function sync(){
   if(busy){again=true;return}
   const last=read(bookmark,null),completed=read(key,[]);
   if(!Array.isArray(completed))return;
   busy=true;
   try{
    const data=await api("/study-stars/",{method:"POST",signal:c.signal,body:{username,completed,...(last?.pending?{resume:last.id}:{})}});
    if(c.signal.aborted)return;
    const current=read(bookmark,null);
    if(data.resume&&JSON.stringify(current)===JSON.stringify(last)){
     localStorage.setItem(bookmark,JSON.stringify({id:data.resume}));
     window.dispatchEvent(new Event("resume24"));
    }
    localStorage.setItem(key,JSON.stringify([...new Set([...read(key,[]),...data.completed])]));
   }catch{/* Retain queued progress until the next connection. */}
   finally{busy=false;if(again&&!c.signal.aborted){again=false;sync()}}
  }
  sync();
  const events=["online","lesson24","focus"];
  events.forEach(e=>window.addEventListener(e,sync));
  return ()=>{c.abort();events.forEach(e=>window.removeEventListener(e,sync))};
 },[user?.username]);
 return hand?<aside className={"dock24 "+hand}>
 {open&&<div className="menu24"><Links prefs={prefs} close={()=>set(false)}/><Speech/><Link to="/personal" onClick={()=>set(false)}>Настройки</Link></div>}
 <button aria-label="Быстрый доступ" aria-expanded={open} onClick={()=>set(!open)}>{open?"×":"✦"}</button></aside>:null;
}

export function Favorites(){
 const {prefs,user}=usePrefs();
 const [,refresh]=useState(0);
 useEffect(()=>{
  const update=()=>refresh(x=>x+1);
  window.addEventListener("resume24",update);return ()=>window.removeEventListener("resume24",update);
 },[]);
 const last=read("deepstep-lessons:"+(user?.username||":local")+":last",null);
 return <div className="fav24"><nav><Link to="/world">✦ DeepStep World</Link><Link to="/personal">⚙ Настроить обзор</Link>
 {last?.id&&<Link to={"/learning-paths?resume="+encodeURIComponent(last.id)}>Продолжить урок →</Link>}</nav>
 <Links prefs={prefs}/></div>;
}

export default function Personal(){
 const {prefs,change}=usePrefs();
 const [msg,say]=useState("");
 return <section className="prefs24">
 <Link to="/dashboard">← Учебный обзор</Link><h1>Мой DeepStep</h1>
 <p>Настройки сохраняются для этого профиля в браузере.</p>
 <Appearance/>
 <article><h2>Быстрый доступ</h2>
 <Links prefs={prefs}/>
 <p>Выбери четыре раздела и клавиши для перехода с Alt. Используй цифры или латинские буквы.</p>
 {prefs.links.map((index,i)=><div className="row24" key={i}>
 <select aria-label={"Раздел "+(i+1)} value={index} onChange={e=>{
  const value=+e.target.value;
  change({links:prefs.links.map((n,j)=>j===i?value:n===value?index:n)});
 }}>{destinations.map(([,title],j)=><option value={j} key={j}>{title}</option>)}</select>
 Alt + <input aria-label={"Клавиша "+(i+1)} value={prefs.keys[i]} onFocus={e=>e.target.select()} onChange={e=>{
  const v=e.target.value.toLowerCase().slice(-1);
  if(!/^[a-z0-9]$/.test(v))return say("Нужна буква или цифра.");
  say("");change({keys:prefs.keys.map((n,j)=>j===i?v:n===v?prefs.keys[i]:n)});
 }}/></div>)}
 <span role="status">{msg}</span>
 <label><input type="checkbox" checked={prefs.compact} onChange={e=>change({compact:e.target.checked})}/> Скрыть большой баннер обзора</label>
 </article><article><h2>Управление и чтение</h2>
 <label>Кнопка под большой палец<select value={prefs.hand} onChange={e=>change({hand:e.target.value})}><option value="">Выключить</option><option value="left">Слева</option><option value="right">Справа</option></select></label>
 <label><input type="checkbox" checked={prefs.reading} onChange={e=>change({reading:e.target.checked})}/> Режим чтения при дислексии</label>
 <p>Больше расстояния между буквами, словами и строками. Текст выровнен по левому краю.</p>
 <label>Звук переходов<select value={prefs.sound} onChange={e=>{change({sound:e.target.value});tone(e.target.value)}}><option value="">Без звука</option><option value="glass">Кристалл</option><option value="warm">Мягкий импульс</option></select></label>
 </article><article><h2>Голосовая навигация</h2><p>Нажми кнопку и произнеси название раздела. Браузер может отправить речь на свой сервис распознавания.</p>
 <Speech/><p>{destinations.map(d=>d[1]).join(" · ")}</p></article>
 <article><h2>Уроки без связи</h2><p>Открой маршрут и сохрани набор. Для переноса прогресса между устройствами войди в один аккаунт.</p>
 <Link to="/learning-paths">Выбрать предмет →</Link></article>
 <button onClick={()=>change({...defaults,look:{holiday:"none"}})}>Вернуть исходные настройки</button>
 </section>;
}