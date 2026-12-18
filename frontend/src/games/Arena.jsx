import {useEffect,useRef,useState} from "react";
import {Link,useNavigate,useParams,useSearchParams} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import "./arena.css";

const modes={race:"Гонка печати",math:"Математическая битва",pair:"Парные головоломки",subject:"Дуэль по предмету"};
const base="/games/arena/";
const title=d=>modes[d.mode]+(d.topic?" · "+d.topic:"");
const time=ms=>Math.ceil(ms/1000)+" с";
function Racer({side}){
 return <svg className="race-ship" viewBox="0 0 110 56" aria-hidden="true">
  <path className="race-flame" fill="currentColor" d="M37 19L0 28L37 37 49 28Z"/>
  <path fill="white" d="M38 24L12 28L38 32Z"/>
  <path fill="currentColor" d="M30 3L55 8L77 20L93 25L93 31L77 36L55 48L30 53L47 31Z"/>
  <path fill="#182448" stroke="currentColor" strokeWidth="2" d="M34 17L67 17Q91 19 108 28Q91 37 67 39H34L43 28Z"/>
  <path fill="#eaf6ff" d="M42 20L74 19L103 28L74 37L42 36L53 28Z"/>
  <path fill="currentColor" d="M45 25L73 24L100 28L73 32L45 31Z"/>
  <path fill="#102242" d="M64 21Q80 21 86 28Q80 35 64 35L58 28Z"/>
  <path fill={side?"#ffcb86":"#88f8ff"} d="M65 23L78 26L63 27Z"/>
 </svg>
}
function Track({d,score,active}){
 return <div className="race-track" data-active={active}>
  {[0,1].map(side=><div className="race-lane" key={side}>
   <div className="race-caption"><b>{d.names[side]||"Ждём соперника"} {side===d.role?"· ты":""}</b><span>{score[side]} / {d.total}</span></div>
   <div className="race-road"><div style={{"--progress":Math.min(1,score[side]/d.total)}}>
    <div className="race-pilot"><Racer side={side}/></div>
   </div></div>
  </div>)}
 </div>
}

function Lobby(){
 const [list,set]=useState(null),[error,warn]=useState(""),[busy,lock]=useState(false);
 const [params]=useSearchParams();
 const [mode,choose]=useState(Object.hasOwn(modes,params.get("mode"))?params.get("mode"):"race");
 const navigate=useNavigate();
 useEffect(()=>{api(base).then(set).catch(()=>warn("Не удалось загрузить арену."))},[]);
 async function create(e){
  e.preventDefault();
  lock(true);warn("");
  try{
   const d=await api(base,{method:"POST",body:{mode,...Object.fromEntries(new FormData(e.currentTarget))}});
   navigate(base+d.id);
  }catch{warn("Не удалось создать матч. Проверь соединение и выбранный предмет.")}
  finally{lock(false)}
 }
 return <>
 <div className="arena-row">{Object.entries(modes).map(([id,name])=><button key={id} aria-pressed={id===mode} onClick={()=>choose(id)}>{name}</button>)}</div>
 <form onSubmit={create}>
 <label>Правила комнаты · длина матча <select name="length">
   <option value="normal">{mode==="race"?"16 слов":mode==="subject"?"До 8 вопросов":"10 заданий"}</option>
   <option value="short">{mode==="race"?"8 слов":mode==="subject"?"До 4 вопросов":"4 задания"}</option>
 </select></label>
 {mode==="race"&&<>
 <Track d={{names:["Ты","Соперник"],total:100}} score={[35,23]} active={false}/>
 <div className="arena-row"><label>Текст <select name="lang"><option value="ru">Русский</option><option value="tg">Тоҷикӣ</option><option value="en">English</option></select></label>
 <label>Соперник <select name="pace" defaultValue="180"><option value="0">Друг по ссылке</option>{[100,180,280].map(n=><option key={n} value={n}>Nova · {n} зн/мин</option>)}</select></label></div>
 </>}
 {mode==="subject"&&<label>Предмет <select required name="category">{list?.topics.map(t=><option key={t.slug} value={t.slug}>{t.name}</option>)}</select></label>}
 <p>{mode==="pair"?"Вместе восстановите последовательности. Отвечайте по очереди.":mode==="race"?"Набери все слова по порядку. Ошибки нужно исправлять.": "Одинаковые задания для двоих. Побеждает тот, у кого больше правильных ответов."} Время — 2 минуты.</p>
 <button disabled={busy||!list||(mode==="subject"&&!list.topics.length)}>Создать матч</button>
 </form>
 {error&&<p role="alert">{error}</p>}
 <h3>Мои матчи</h3>
 {list&&!list.rooms.length&&<p>Здесь появятся твои матчи и повторы.</p>}
 {list?.rooms.map(r=><Link className="arena-item" key={r.id} to={base+r.id}>{title(r)} · {r.names.join(" / ")} <strong>{r.phase==="done"?"Повтор":r.phase==="waiting"?"Ожидание":"В игре"} →</strong></Link>)}
 </>
}
function Driver({d,send,onProgress}){
 const [draft,type]=useState(d.text.slice(0,d.score[d.role]));
 const progress=useRef(null);
 const correct=Array.from(draft).findIndex((c,i)=>c!==d.text[i]);
 const n=correct<0?draft.length:correct;
 useEffect(()=>{onProgress(n)},[n,onProgress]);
 const sent=d.score[d.role];
 useEffect(()=>{
  progress.current=()=>{if(n>sent)send({action:"play",value:d.text.slice(0,n)})};
  if(n===d.total&&sent<n)progress.current();
 },[n,sent,d.text,d.total,send]);
 useEffect(()=>{
  const timer=setInterval(()=>progress.current?.(),260);
  return ()=>clearInterval(timer);
 },[]);
 return <>
 <p className="race-copy"><span>{d.text.slice(0,n)}</span><mark data-error={correct>=0}>{d.text[n]}</mark>{d.text.slice(n+1)}</p>
 <input autoFocus spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" aria-label="Набирай текст" placeholder="Набирай текст здесь" value={draft} maxLength={d.total} onPaste={e=>e.preventDefault()} onDrop={e=>e.preventDefault()} onChange={e=>type(e.target.value)}/>
 {correct>=0&&<p role="status">Исправь символ №{n+1}</p>}
 </>
}
function Room({id}){
 const [d,set]=useState(null),[error,warn]=useState(""),[busy,lock]=useState(false);
 const [params]=useSearchParams();
 const [now,tick]=useState(Date.now),[replay,seek]=useState(null),[running,run]=useState(false);
 const [local,onProgress]=useState(0);
 const [copied,copy]=useState("");
 const url=base+id+"/";
 const latest=useRef(null),writing=useRef(false);
 function accept(next){
  const prev=latest.current;
  if(prev&&(prev.phase==="done"||next.version<prev.version||(prev.version===next.version&&next.ms<prev.ms)))return;
  next.at=Date.now();latest.current=next;set(next);warn("");
 }
 useEffect(()=>{
  let stopped=false,timer;
  async function refresh(){
   if(stopped||latest.current?.phase==="done")return;
   try{
    const next=await api(url);
    if(!stopped)accept(next);
   }catch{if(!stopped)warn("Связь прервана. Повторяем запрос…")}
   if(!stopped)timer=setTimeout(refresh,document.hidden?3500:latest.current?.phase==="waiting"?1300:latest.current?.phase==="countdown"?160:550);
  }
  refresh();
  const clock=setInterval(()=>{if(latest.current?.phase==="done")clearInterval(clock);else tick(Date.now())},100);
  return ()=>{stopped=true;clearTimeout(timer);clearInterval(clock)};
 },[url]);
 async function send(body){
  if(writing.current)return;
  writing.current=true;lock(true);
  try{accept(await api(url,{method:"POST",body}))}
  catch{warn("Не удалось передать ход. Проверь соединение.")}
  finally{writing.current=false;lock(false)}
 }
 const ended=replay===d?.ms;
 useEffect(()=>{
  if(!running||ended)return;
  const timer=setInterval(()=>seek(t=>{const next=Math.min(d.ms,t+100);if(next===d.ms)clearInterval(timer);return next}),50);
  return ()=>clearInterval(timer);
 },[running,d?.ms,ended]);
 async function share(view){
  const link=location.origin+base+id+(view?"?watch=1":"");
  try{await navigator.clipboard.writeText(link);copy(view?"Ссылка зрителя скопирована":"Ссылка игрока скопирована")}
  catch{copy(link)}
 }
 if(!d)return <p>{error||"Загрузка матча…"}</p>;
 const done=d.phase==="done",watch=d.role<0,waiting=d.phase==="waiting";
 const elapsed=done?replay??d.ms:Math.min(d.limit,d.ms+Math.max(0,now-d.at));
 const score=replay===null?[...d.score]:d.events.reduce((a,[t,i,v])=>{if(t<=elapsed)a[i]=v;return a},[0,0]);
 if(!done&&!watch&&d.mode==="race")score[d.role]=Math.max(score[d.role],local);
 if(d.pace)score[1]=Math.min(d.total,Math.max(0,Math.floor(elapsed*d.pace/60000)));
 const pair=d.mode==="pair";
 return <>
 <div className="arena-row"><Link to="/games/arena">← Арена</Link>
 {waiting&&!watch&&<button onClick={()=>share(false)}>Пригласить друга</button>}
 <button onClick={()=>share(true)}>Ссылка зрителя</button></div>
 {copied&&<p>{copied}</p>}
 <h3>{title(d)} {watch&&"· Зритель"}</h3>
 <p>Правила · {d.limit/1000} с · {d.mode==="race"?d.total+" символов · исправляй ошибки":d.total+" заданий · "+(pair?"ходите по очереди":"побеждает самый точный")}</p>
 {waiting?<p>Ожидаем второго игрока…</p>:<strong>{d.phase==="countdown"?(elapsed<0?"Старт через "+time(-elapsed):"Старт…"):done?"Время · "+time(elapsed):"Осталось · "+time(d.limit-elapsed)}</strong>}
 {waiting&&watch&&!params.has("watch")&&<button disabled={busy} onClick={()=>send({action:"join"})}>Присоединиться</button>}
 <Track d={d} score={score} active={!waiting&&(!done||(running&&elapsed<d.ms))&&elapsed>=0}/>
 {error&&<p role="alert">{error}</p>}
 {d.phase==="live"&&!watch&&(d.text?<Driver d={d} send={send} onProgress={onProgress}/>:d.options?<><h3>{d.question}</h3><div className="arena-row">
 {d.options.map((option,i)=><button key={d.index+"-"+i} disabled={busy} onClick={()=>send({action:"play",index:d.index,value:String(i)})}>{option}</button>)}</div></>:<p>Ждём второго игрока…</p>)}
 {done&&<>
 <h3>{pair?"Вместе · "+(score[0]+score[1])+" из "+d.total:replay!=null&&elapsed<d.ms?"Повтор":d.result===-1?"Ничья":"Победа · "+d.names[d.result]}</h3>
 <div className="arena-row"><button onClick={()=>{if(replay===null||elapsed>=d.ms){seek(0);run(true)}else run(!running)}}>{running&&elapsed<d.ms?"Пауза":"Смотреть повтор"}</button>
 <input type="range" aria-label="Позиция повтора" min="0" max={d.ms} value={elapsed} onChange={e=>{run(false);seek(+e.target.value)}}/>
 <Link to={"/games/arena?mode="+d.mode}>Новая игра →</Link></div>
 </>}
 </>
}
export default function Arena(){
 const {matchId}=useParams(),{user,loading}=useAuth();
 if(loading)return null;
 if(!user)return <Link to="/login" state={{next:location.pathname+location.search}}>Войти для участия или просмотра →</Link>;
 return <section className="arena" key={user.username}>{matchId?<Room id={matchId} key={matchId}/>:<Lobby/>}</section>
}
