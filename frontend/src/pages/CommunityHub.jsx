import {useEffect,useRef,useState,useCallback} from "react";
import {Link,useParams,useSearchParams,useLocation} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import "./communityHub.css";

const tabs={room:"Комнаты",goal:"Общие цели",meeting:"Встречи",material:"Материалы",project:"Биржа проектов",members:"Участники",messages:"Поиск сообщений",saved:"★ Избранное"};
const actions={meeting:"Я приду",project:"Вступить в команду",goal:"Я выполнил"};
const date=s=>new Date(s).toLocaleString("ru");
export default function CommunityHub(){
 const {user,loading}=useAuth();
 const {groupId}=useParams();
 const location=useLocation();
 if(loading)return <p>Загрузка…</p>;
 if(!user)return <Link to="/login" state={{next:location.pathname+location.search}}>Войти для доступа к группе →</Link>;
 return <Hub key={groupId+":"+user.username} id={groupId} username={user.username}/>;
}

function Timer({entry:e,offset,send}){
 const [now,tick]=useState(Date.now);
 const [minutes,change]=useState(25);
 useEffect(()=>{
   const timer=setInterval(()=>tick(Date.now()),500);
   return ()=>clearInterval(timer);
 },[]);
 const left=e.deadline?Math.max(0,Math.ceil((Date.parse(e.deadline)-now-offset)/1000)):e.remaining;
 const run=action=>send(action,{id:e.id,revision:e.revision,minutes});
 return <div className="hub-line">
   <strong role="timer">{String(Math.floor(left/60)).padStart(2,"0")}:{String(left%60).padStart(2,"0")}</strong>
   {!left&&<select aria-label="Длительность" value={minutes} onChange={ev=>change(+ev.target.value)}>{[1,5,10,15,25,45,60].map(m=><option key={m} value={m}>{m} мин</option>)}</select>}
   <button onClick={()=>run(!left?"start":e.deadline?"pause":"resume")}>{!left?"Запустить":e.deadline?"Пауза":"Продолжить"}</button>
   {!!left&&<button onClick={()=>run("reset")}>Сбросить</button>}
   {!left&&e.deadline&&<span>Сессия завершена</span>}
 </div>;
}

function QR({url}){
 const [src,set]=useState("");
 useEffect(()=>{
   let active=true;
   import("qrcode").then(q=>q.default.toDataURL(url,{width:260})).then(s=>{if(active)set(s)}).catch(()=>{if(active)set("error")});
   return ()=>{active=false};
 },[url]);
 return <div>{src&&src!=="error"&&<img src={src} alt="QR-код материала"/>}
   <p>Только для участников группы. На другом устройстве нужен доступ к этому адресу.</p>
   <input aria-label="Ссылка на материал" readOnly value={url} onFocus={e=>e.target.select()}/>
 </div>;
}

function Messages({url,send,saved,refresh}){
 const [q,search]=useState(""),[page,set]=useState(null),[history,back]=useState([]);
 const before=history.at(-1)||"";
 useEffect(()=>{
   const controller=new AbortController();
   const timer=setTimeout(()=>api(url+"?"+new URLSearchParams({q,saved:saved?"1":"0",before}),{signal:controller.signal})
     .then(d=>{if(!controller.signal.aborted)set(d)}).catch(()=>{if(!controller.signal.aborted)set({error:true})}),250);
   return ()=>{controller.abort();clearTimeout(timer)};
 },[q,url,saved,refresh,before]);
 return <>
   <input type="search" placeholder="Текст или автор в чате группы" aria-label="Поиск сообщений" maxLength={100} value={q} onChange={e=>{search(e.target.value);back([])}}/>
   {page?.error?<p>Не удалось загрузить сообщения.</p>:page?.messages?.length===0?<p>Нет сообщений.</p>:page?.messages?.map(m=><article key={m.id}>
     <small>{m.author__username} · {date(m.created_at)}</small>
     <p>{m.body||"Голосовое сообщение · "+m.voice_seconds+" с"}</p>
     <button onClick={()=>send("save",{id:m.id,enabled:!m.saved})}>{m.saved?"★ Убрать":"☆ Сохранить"}</button>
   </article>)}
   <div className="hub-line">{before&&<button onClick={()=>back(history.slice(0,-1))}>Новее</button>}{page?.more&&<button onClick={()=>back([...history,page.messages.at(-1).id])}>Старее</button>}</div>
 </>;
}

function Hub({id,username}){
 const [params,nav]=useSearchParams();
 const tab=Object.hasOwn(tabs,params.get("tab"))?params.get("tab"):"room";
 const focus=Number(params.get("item"));
 const [data,set]=useState(null),[error,warn]=useState(""),[busy,lock]=useState(false);
 const [qr,display]=useState(0),[refresh,bump]=useState(0);
 const seq=useRef(0);
 const group="/groups/"+id,url="/practice"+group+"/community/";
 const load=useCallback(async()=>{
   const n=++seq.current;
   try{
     const d=await api(url);
     if(n===seq.current){set({...d,offset:Date.parse(d.now)-Date.now()});warn(e=>e.startsWith("Не удалось открыть")?"":e)}
   }catch{if(n===seq.current){set(null);warn("Не удалось открыть сообщество. Проверь подключение и участие в группе.")}}
 },[url]);
 useEffect(()=>{
   const first=setTimeout(load,0);
   const t=setInterval(()=>{if(!document.hidden)load()},tab==="room"&&focus?3500:15000);
   return ()=>{clearInterval(t);clearTimeout(first)};
 },[load,tab,focus]);
 async function send(action,body){
   if(busy)return;
   lock(true);warn("");
   try{
     const d=await api(url,{method:"POST",body:{action,...body}});
     if(action==="save")bump(v=>v+1);
     if(action==="create"&&body.kind==="room")nav({tab,item:d.id});
     if(action==="delete"&&body.id===focus)nav({tab});
     await load();return true;
   }catch{warn("Изменение не сохранено. Проверь данные и актуальное состояние комнаты.");await load();return false}
   finally{lock(false)}
 }
 async function create(ev,kind){
   ev.preventDefault();
   const form=ev.currentTarget;
   const fields=Object.fromEntries(new FormData(form));
   if(fields.starts)fields.starts=new Date(fields.starts).toISOString();
   if(kind==="post")Object.assign(fields,{id:focus,title:"Сообщение"});
   if(await send("create",{kind,...fields}))form.reset();
 }
 const me=data?.people.find(p=>p.me);
 const entries=data?.entries.filter(e=>tab==="saved"?e.star:e.kind===tab&&(!focus||focus===e.id))||[];
 function card(e){
   const joined=e.people.includes(username);
   const toggle=(action,enabled)=>send(action,{id:e.id,enabled});
   const inside=focus===e.id&&tab==="room";
   return <article key={e.id}>
     <div className="hub-line"><small>{tabs[e.kind]||"Сообщение"} · {e.author}</small>
       <button aria-pressed={e.star} onClick={()=>toggle("star",!e.star)}>{e.star?"★ Убрать":"☆ В избранное"}</button></div>
     <h3>{e.title}{e.closed?" · Закрыто":""}</h3>
     {e.text&&<p>{e.text}</p>}
     {e.link&&<a href={e.link} target="_blank" rel="noreferrer">Открыть · {new URL(e.link).hostname} ↗</a>}
     {e.kind==="meeting"&&<strong>{date(e.starts)} · местное время</strong>}
     {e.kind==="goal"&&<><progress value={e.people.length} max={e.target}/><span>{e.people.length} из {e.target} · {e.people.length>=e.target?"Цель достигнута":"участников выполнили"}</span></>}
     {!!e.people.length&&<p>{e.people.join(", ")}</p>}
     {inside&&<><h3>Общий таймер</h3><Timer entry={e} offset={data.offset} send={send}/>
       <Link to={group+"/chat"}>Голосовая связь группы →</Link>
       <form onSubmit={ev=>create(ev,"post")}><textarea required maxLength={2000} name="text" aria-label="Сообщение комнаты" placeholder="Сообщение комнаты"/><button>Отправить</button></form>
       {data.entries.filter(p=>p.parent===e.id).map(card)}</>}
     <div className="hub-line">
       {e.kind==="room"&&!inside&&<button onClick={()=>nav({tab:"room",item:e.id})}>Войти в комнату</button>}
       {e.kind==="material"&&<button onClick={()=>display(qr===e.id?0:e.id)}>QR-код</button>}
       {actions[e.kind]&&!e.closed&&<button onClick={()=>toggle("join",!joined)}>{joined?"Отменить участие":actions[e.kind]}</button>}
       {e.manage&&actions[e.kind]&&<button onClick={()=>toggle("close",!e.closed)}>{e.closed?"Открыть":"Закрыть"}</button>}
       {e.manage&&<button onClick={()=>{if(confirm(e.kind==="room"?"Удалить комнату вместе со всеми сообщениями?":"Удалить запись?"))send("delete",{id:e.id})}}>Удалить</button>}
     </div>
     {e.kind==="material"&&qr===e.id&&<QR url={location.origin+group+"/community?tab=material&item="+e.id}/>}
   </article>;
 }
 return <section className="hub32">
   <div className="hub-line"><Link to={group}>← К группе</Link><Link to={group+"/chat"}>Чат группы →</Link></div>
   <h1>{data?.title||"Сообщество"}</h1>
   <nav>{Object.entries(tabs).map(([k,label])=><button key={k} aria-pressed={tab===k} onClick={()=>{nav({tab:k});display(0);warn("")}}>{label}</button>)}</nav>
   {error&&<p role="alert">{error}</p>}
   {data&&<fieldset disabled={busy} key={tab+focus}>
     {!!focus&&<button onClick={()=>nav({tab})}>← {tabs[tab]}</button>}
     {tab==="members"?<>
       <form onSubmit={ev=>{ev.preventDefault();send("status",{text:ev.currentTarget.elements.statusText.value})}}>
         <input name="statusText" defaultValue={me?.status} maxLength={80} placeholder="Мой статус" aria-label="Мой статус"/><button>Сохранить статус</button>
       </form>
       {data.people.map(p=><article key={p.id}><h3>{p.name} · ★ {p.rating}</h3><p>{p.status||"Без статуса"}</p>
        {!p.me&&<button onClick={()=>send("thanks",{id:p.id,enabled:!p.voted})}>{p.voted?"Отозвать благодарность":"Поблагодарить"}</button>}
       </article>)}
     </>:<>
       {tab!=="saved"&&tab!=="messages"&&!focus&&<details><summary>＋ Добавить · {tabs[tab]}</summary>
         <form onSubmit={ev=>create(ev,tab)}>
           <input name="title" required maxLength={120} placeholder="Название" aria-label="Название"/>
           <textarea name="text" placeholder={tab==="project"?"Цель проекта и кого ищешь":"Описание"} aria-label="Описание" maxLength={2000} required={tab==="project"}/>
           {tab==="meeting"&&<label>Дата и время встречи<input type="datetime-local" required name="starts" min={new Date(Date.parse(data.now)-new Date(data.now).getTimezoneOffset()*60000).toISOString().slice(0,16)}/></label>}
           {tab==="goal"&&<label>Сколько участников должны выполнить цель<input name="target" type="number" min="1" max={data.people.length} defaultValue={data.people.length} required/></label>}
           {["material","project","meeting"].includes(tab)&&<input type="url" name="link" aria-label="Ссылка" maxLength={500} placeholder="https://…" required={tab==="material"}/>}
           <button>Опубликовать</button>
         </form>
       </details>}
       {entries.map(card)}
       {!entries.length&&tab!=="messages"&&<p>{focus?"Запись недоступна.":"Здесь пока нет записей."}</p>}
       {["messages","saved"].includes(tab)&&<Messages url={url} saved={tab==="saved"} send={send} refresh={refresh}/>}
     </>}
   </fieldset>}
 </section>;
}
