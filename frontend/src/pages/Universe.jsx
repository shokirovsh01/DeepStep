import {useEffect,useState} from "react";
import {Link,Navigate,useLocation} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import "./universe.css";

const panels={live:"Universe Live",os:"DeepStep OS",academy:"Academy",creator:"Creator",twin:"Digital Twin"};
const apps={daily:"Задание дня",sandbox:"Песочница",assistant:"ИИ-помощник",notes:"Заметки",groups:"Группы",games:"Игры",focus:"Фокус",academy:"Экзамены",statistics:"Статистика"};
const blank={text:"",question:"",answer:""};
const path="/universe/";

function Desktop({storage}){
 const [desk,set]=useState(()=>{
   try{return JSON.parse(localStorage.getItem(storage))||{pins:["daily","sandbox"],note:""}}catch{return {pins:[],note:""}}
 });
 const [error,warn]=useState(false);
 function save(change){
   const next={...desk,...change};
   set(next);
   try{localStorage.setItem(storage,JSON.stringify(next));warn(false)}catch{warn(true)}
 }
 return <><h2>Рабочий стол</h2><p>Закрепи приложения звёздочкой. Настройки и черновик хранятся в этом браузере.</p>
 <div className="uGrid">{[...desk.pins,...Object.keys(apps).filter(k=>!desk.pins.includes(k))].map(k=>{
   const on=desk.pins.includes(k);
   return <article key={k}><div className="uRow"><Link to={"/"+k}>{apps[k]} ↗</Link>
    <button aria-pressed={on} aria-label={"Закрепить "+apps[k]} onClick={()=>save({pins:on?desk.pins.filter(v=>v!==k):[...desk.pins,k]})}>{on?"★":"☆"}</button></div></article>
 })}</div><label>Быстрая запись<textarea maxLength={4000} value={desk.note} onChange={e=>save({note:e.target.value})}/></label>{error&&<p role="alert">Браузер не сохранил изменения.</p>}</>
}

function Twin({rows}){
 const [goal,set]=useState(80);
 return <><h2>Мой учебный профиль</h2><p>Последние 50 тестов. Сначала темы с самой низкой точностью.</p>
 {!rows.length?<Link to="/challenges">Пройти первый тест →</Link>:<>
 <label>Цель по точности · {goal}%<input type="range" min="50" max="95" step="5" value={goal} onChange={e=>set(Number(e.target.value))}/></label>
 <p>Сколько верных ответов подряд нужно для достижения цели, если текущие ответы останутся в расчёте</p>
 <div className="uGrid">{rows.map(r=>{
 const need=Math.ceil((goal*r.total-100*r.right)/(100-goal));
 return <article key={r.name}><h3>{r.name}</h3><progress value={r.right} max={r.total}/><p>{r.right} из {r.total} · {Math.round(100*r.right/r.total)}%</p>
 <strong>{need>0?"Ещё "+need+" подряд":"Цель достигнута"}</strong></article>
 })}</div><Link to="/my-work/mistakes">Разобрать ошибки →</Link></>}</>
}

function Hub({user}){
 const tab=useLocation().hash.slice(1)||"live";
 const [data,set]=useState(null),[issue,warn]=useState(""),[busy,lock]=useState(false);
 const [lessons,edit]=useState([blank]),[title,name]=useState(""),[notice,say]=useState("");
 useEffect(()=>{
   let active=true,pending=false;
   async function refresh(){
     if(pending)return;
     pending=true;
     try{
       const result=await api(path);
       if(active){set(result);warn("")}
     }catch{if(active)warn("Связь прервалась. Обнови страницу.")}
     finally{pending=false}
   }
   refresh();
   const timer=tab==="live"?setInterval(()=>{if(!document.hidden)refresh()},20000):null;
   return ()=>{active=false;clearInterval(timer)}
 },[tab]);
 async function submit(body,message){
   lock(true);warn("");say("");
   try{
     await api(path,{method:"POST",body});
     say(message);
     if(body.action==="create"){edit([blank]);name("")}
     try{set(await api(path))}catch{warn("Изменения сохранены. Обнови страницу.")}
   }catch(e){warn(e.status===404?"Курс закрыт или код неверный.":e.data?.detail||"Проверь код и заполнение полей.")}
   finally{lock(false)}
 }
 return <section className="u35">
 <header><small>DEEPSTEP　 /　 35</small><h1>{Object.hasOwn(panels,tab)?panels[tab]:panels.live}</h1>
 <nav><Link to="/universe/map">Карта вселенной</Link>{Object.entries(panels).map(([k,v])=><Link key={k} aria-current={tab===k?"page":undefined} to={"#"+k} onClick={()=>{say("");warn("")}}>{v}</Link>)}</nav></header>
 {issue&&<p role="alert">{issue}</p>}<div role="status">{notice}</div>
 {!data&&!issue&&<p>Загрузка…</p>}
 {data&&<fieldset disabled={busy}>
 {tab==="os"?<Desktop storage={"ds.desk."+user.username}/>:tab==="twin"?<Twin rows={data.twin}/>:tab==="creator"?<>
 <h2>Создать мини-курс</h2><p>До 12 уроков с коротким ответом. После сохранения можно открыть доступ по коду.</p>
 <form onSubmit={e=>{e.preventDefault();submit({action:"create",title,lessons},"Курс сохранён. Теперь можно открыть доступ.")}}>
 <input aria-label="Название курса" placeholder="Название курса" value={title} required maxLength={100} onChange={e=>name(e.target.value)}/>
 {lessons.map((l,i)=><article key={i}><h3>Урок {i+1}</h3>
 {Object.entries({text:"Текст урока",question:"Вопрос",answer:"Верный ответ"}).map(([k,label])=>{
 const Field=k==="text"?"textarea":"input";
 return <Field key={k} required maxLength={{text:3000,question:300,answer:150}[k]} placeholder={label} aria-label={label} value={l[k]} onChange={e=>edit(lessons.map((item,j)=>i===j?{...item,[k]:e.target.value}:item))}/>
 })}
 {lessons.length>1&&<button type="button" onClick={()=>edit(lessons.filter((_,j)=>j!==i))}>Убрать урок</button>}</article>)}
 <div className="uRow"><button type="button" disabled={lessons.length>=12} onClick={()=>edit([...lessons,blank])}>＋ Урок</button><button type="submit">Сохранить курс</button></div></form>
 <h2>Мои курсы</h2>{data.own.map(c=><article key={c.code}><h3>{c.title}</h3><p>Уроков · {c.count}　 Участников · {c.students}</p>
 {c.published&&<label>Код для Academy<input readOnly onFocus={e=>e.target.select()} value={c.code}/></label>}
 <button onClick={()=>submit({action:c.published?"hide":"publish",code:c.code},c.published?"Курс закрыт":"Доступ открыт")}>{c.published?"Закрыть доступ":"Открыть по коду"}</button></article>)}</>:tab==="academy"?<>
 <h2>Курсы по приглашению</h2><Link to="/academy">Библиотека и экзамены ↗</Link>
 <form onSubmit={e=>{e.preventDefault();submit({action:"join",code:e.target.elements.code.value.trim()},"Курс в библиотеке")}}>
 <input name="code" required placeholder="Код курса" aria-label="Код курса"/><button type="submit">Присоединиться</button></form>
 {data.library.map(c=><article key={c.code}><h3>{c.title} · {c.done}/{c.count}</h3><progress value={c.done} max={c.count}/>
 {!c.published?"Доступ закрыт":c.done===c.count?"✓ Курс пройден":<form key={c.done} onSubmit={e=>{e.preventDefault();submit({action:"answer",code:c.code,index:c.done,answer:e.target.elements.answer.value},"Верно!")}}>
 <p style={{whiteSpace:"pre-wrap"}}>{c.text}</p><label>{c.question}<input name="answer" required maxLength={150}/></label><button type="submit">Проверить</button></form>}</article>)}</>:<>
 <h2>Активность за последний час</h2><p>Обновление каждые 20 секунд</p>
 <div className="uGrid"><article><h2>◉ {data.online}</h2>Сейчас в сети</article><article><h2>{data.rounds}</h2>Пройдено тестов</article></div>
 {data.topics.map(t=><article key={t.category__name}>{t.category__name} · {t.rounds}<progress value={t.rounds} max={data.rounds}/></article>)}
 {!data.rounds&&<p>За этот час пока нет завершённых тестов.</p>}
 <div className="uRow"><Link to="/live-quiz">Живая викторина ↗</Link><Link to="/challenges">Пройти тест ↗</Link></div></>}
 </fieldset>}</section>
}
export default function Universe(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Hub user={user} key={user.username}/>:<Navigate to="/login" replace/>
}