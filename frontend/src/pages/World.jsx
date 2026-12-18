import {useCallback,useEffect,useState} from "react";
import {Link,Navigate} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import SpaceRadio from "../components/SpaceRadio";
import Scene from "./WorldScene";
import Film from "./WorldFilm";
import "./world26.css";

const jobs={
 dev:["Разработчик",["Сайт падает после обновления. Первый шаг?","Добавить новые функции","Воспроизвести сбой и изучить журнал","Поменять цвета"],["Ошибка найдена. Как защититься от повтора?","Добавить тест на этот случай","Удалить журнал","Пропустить проверку"],["Как выпустить исправление?","Сразу всем пользователям","Отключить мониторинг","Постепенно, с проверкой и планом отката"]],
 design:["Дизайнер",["Ученики теряются в меню. С чего начать?","Добавить разделы","Сменить шрифт","Понаблюдать за поиском нужной страницы"],["Как проверить новую навигацию?","Спросить только автора","Дать ученикам задачу в прототипе","Посчитать цвета"],["Как оценить результат?","Сравнить время и число ошибок","Измерить размер макета","Сравнить количество иконок"]],
 data:["Аналитик",["Число регистраций удвоилось. Что проверить?","Дубликаты и способ подсчёта","Цвет диаграммы","Название проекта"],["С чем сравнить активность в понедельник?","С ночью в субботу","С одной минутой во вторник","С прошлыми понедельниками"],["Продажи выросли после рекламы. Что написать?","Причина точно в рекламе","Есть связь, для причинного вывода нужна проверка","Реклама точно бесполезна"]]
};

function Shift({run,busy}){
 const [job,pick]=useState("dev"),[answers,set]=useState([]),[result,show]=useState(null);
 const task=jobs[job][answers.length+1];
 return <><div className="w-row">{Object.entries(jobs).map(([k,v])=><button key={k} disabled={busy} aria-pressed={job===k} onClick={()=>{pick(k);set([]);show(null)}}>{v[0]}</button>)}</div>
 {result?<><h3>Смена завершена · {result.filter(Boolean).length} / 3</h3>
 {result.map((ok,i)=><p key={i}>{ok?"✓":"Повтори"} · {jobs[job][i+1][0]}<br/>Твой выбор — {jobs[job][i+1][answers[i]+1]}</p>)}
 <button onClick={()=>{set([]);show(null)}}>Новая смена</button></>:<>
 <h3>{["09:00","13:00","17:00"][answers.length]} · {task[0]}</h3>
 {task.slice(1).map((a,i)=><button className="w-answer" key={a} disabled={busy} onClick={async()=>{
 const next=[...answers,i];
 if(next.length===3){
  const d=await run({action:"shift",job,answers:next});
  if(!d)return;
  show(d.matches);
 }
 set(next);
 }}>{a}</button>)}</>}</>;
}

function Race({data,run,busy,repair}){
 const [round,start]=useState(null),[results,save]=useState([]);
 const pool=data.questions.filter(q=>!repair||q.repair).slice(0,5);
 const q=round?.[results.length];
 const previous=round?.slice(0,results.length).filter(a=>a.previous).length;
 const right=results.filter(a=>a.correct).length;
 const done=data.damaged-data.pending;
 return <>
 {repair&&<><div className="w-planet" style={{"--life":(data.damaged?done/data.damaged:1)*100+"%"}}/>
 <p>Восстановлено {done} из {data.damaged} участков · осталось {data.pending}</p></>}
 {round&&<h3>Сейчас {right} · В прошлых тестах {previous}</h3>}
 {results.length>0&&<p role="status">{results.at(-1).correct?"Верно!":"Ошибка."} {results.at(-1).explanation}</p>}
 {q?<><p>{results.length+1} / {round.length} · {q.prompt}</p>
 {q.options.map((o,i)=><button className="w-answer" disabled={busy} key={i} onClick={async()=>{
 const d=await run({action:"play",question:q.id,choice:i});
 if(d)save([...results,{correct:d.correct,explanation:d.explanation}]);
 }}>{o}</button>)}</>:<>
 {round&&<p>{right>previous?"Ты улучшил результат!":right===previous?"Результат совпал":"В прошлый раз было больше верных ответов"}</p>}
 {pool.length?<button onClick={()=>{start(pool);save([])}}>{repair?"Исправить ошибки":"Повторить вопросы"} · {pool.length}</button>:<p>{repair?"Ошибок для восстановления нет.":"Пройди первый тест, чтобы начать сравнение."}</p>}
 <Link to="/challenges">К заданиям →</Link></>}</>;
}

function History({data,film}){
 const [index,select]=useState(data.months.length-1),[year,choose]=useState(data.months.at(-1)?.month.slice(0,4));
 const m=data.months[index];
 if(!m)return <Link to="/challenges">Пройти тест и начать историю →</Link>;
 if(film)return <><label>Год <select value={year} onChange={e=>choose(e.target.value)}>{[...new Set(data.months.map(v=>v.month.slice(0,4)))].map(y=><option key={y}>{y}</option>)}</select></label>
 <Film key={year} months={data.months.filter(a=>a.month.startsWith(year))} year={year}/></>;
 return <><h3>{m.month} · {m.xp} XP за тесты</h3>
 <input aria-label="Месяц с тестами" type="range" min={0} max={data.months.length-1} value={index} onChange={e=>select(Number(e.target.value))}/>
 <p>Верно {m.right} из {m.total} · по предметам</p>
 {Object.entries(m.subjects).map(([name,n])=><p key={name}>{name} · {n}<progress max={Math.max(1,m.total)} value={n}/></p>)}</>;
}

const tabs=["Город знаний","Машина времени","Гонка с собой","Планета ошибок","Капсула времени","Рабочий день","Фильм года"];
function Hub(){
 const [data,update]=useState(null),[error,warn]=useState(""),[busy,lock]=useState(false),[tab,open]=useState(0);
 useEffect(()=>{
  let live=true;
  api("/world/").then(d=>{if(live)update(d)}).catch(()=>{if(live)warn("Не удалось загрузить мир. Обнови страницу.")});
  return ()=>{live=false};
 },[]);
 const onStation=useCallback(station=>update(old=>({...old,station})),[]);
 useEffect(()=>{
  if(tab!==4||!data)return;
  const next=data.boxes.filter(b=>!b.text).sort((a,b)=>a.opens.localeCompare(b.opens))[0];
  const delay=next?Date.parse(next.opens)-Date.now():0;
  if(!delay||delay>2147482000)return;
  let live=true;
  const timer=setTimeout(()=>api("/world/").then(d=>{if(live)update(d)}).catch(()=>{}),Math.max(5000,delay+1000));
  return ()=>{live=false;clearTimeout(timer)};
 },[tab,data]);
 async function run(body){
  if(busy)return;
  lock(true);warn("");
  try{
   const d=await api("/world/",{method:"POST",body});
   update(d);return d;
  }catch{warn("Не удалось сохранить. Проверь сеть и обнови страницу.")}
  finally{lock(false)}
 }
 if(!data)return <p role="status">{error||"Загружаем историю…"}</p>;
 const energy=data.station.energy||0;
 return <section className="world26">
 <header className="w-row"><div><small>ОРБИТАЛЬНЫЙ ЦЕНТР</small><h1>DeepStep World</h1></div>
 <div className="w-row">Космическое радио <SpaceRadio className="choice-pill"/></div></header>
 <nav className="w-row">{tabs.map((t,i)=><button disabled={busy} aria-pressed={tab===i} key={t} onClick={()=>open(i)}>{t}</button>)}</nav>
 {error&&<p role="alert">{error}</p>}
 <article><h2>{tabs[tab]}</h2>
 {tab===0&&<>
 <Scene data={data} onStation={onStation}/>
 <h3>Общая станция · уровень {1+Math.floor(energy/50)}</h3>
 <progress max="50" value={energy%50}/>
 <p>{energy} энергии · участников {data.station.pilots} · твой вклад {data.energy}</p>
 <p>Башни растут с верными ответами в тестах. Станция получает энергию за каждый новый исправленный вопрос и лучшие результаты смен.</p>
 <div className="w-row">{Object.entries(data.city).map(([name,n])=><span key={name}>{name} · {n}</span>)}<Link to="/challenges">Развивать город →</Link></div></>}
 {(tab===1||tab===6)&&<History data={data} film={tab===6}/>}
 {(tab===2||tab===3)&&<Race key={tab} repair={tab===3} data={data} busy={busy} run={run}/>}
 {tab===4&&<>
 <form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await run({action:"seal",text:f.elements.message.value,days:Number(f.elements.days.value)}))f.reset()}}>
 <label>Письмо себе<textarea required name="message" maxLength={600} placeholder="Что хочется вспомнить через месяц?"/></label>
 <label>Открыть через столько дней <input type="number" name="days" min="1" max="365" required defaultValue="30"/></label>
 <button disabled={busy||data.boxes.length>=50}>Запечатать · {data.boxes.length}/50</button></form>
 {data.boxes.slice().reverse().map(b=><p key={b.opens}>{new Date(b.opens).toLocaleString()} · {b.text||"Запечатано"}</p>)}</>}
 {tab===5&&<Shift run={run} busy={busy}/>}
 </article></section>;
}

export default function World(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Hub key={user.username}/>:<Navigate to="/login" replace/>;
}