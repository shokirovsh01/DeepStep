import {useEffect,useState} from "react";
import {Link,Navigate} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import "./career.css";
import "./academy.css";

const tabs=["Библиотека","Устный счёт","НТЦ","Контрольная","Расписание"];
const subjects=[
 ["Таджикский язык","Ҷамъи «китоб» бо пасванди -ҳо","китобҳо","Антоними «калон»","хурд"],
 ["Математика","Корень уравнения 3x + 2 = 20","6","Площадь квадрата со стороной 9","81"],
 ["Химия","Формула воды","H2O","Символ натрия","Na"],
 ["Физика","Путь за 8 с при скорости 5 м/с, в м","40","Сила при массе 3 кг и ускорении 4 м/с², в Н","12"],
 ["География","Столица Кыргызстана","Бишкек","Самый большой океан (одно слово)","Тихий"],
 ["Иностранный язык · английский","Past Simple глагола go","went","Множественное число child","children"],
 ["История","Год обретения независимости Таджикистаном","1991","В каком году Таджикистан вступил в ООН?","1992"],
 ["Литература · русский вариант","Фамилия автора «Евгения Онегина»","Пушкин","Фамилия автора «Мцыри»","Лермонтов"],
 ["Право","Год принятия Конституции Республики Таджикистан","1994","Сколько палат в Маджлиси Оли?","2"],
 ["Биология","Органоид фотосинтеза","хлоропласт","Сколько камер в сердце человека?","4"]
];
const groups=[[0,1,2,3],[0,1,4,5],[0,6,7,5],[0,6,8,5],[0,9,2,3]];
const names=["Техника и естественные науки","Экономика и география","Филология, педагогика и искусство","Обществознание и право","Медицина, биология и спорт"];
const resources=[
 ["Астрономия","Солнечная система в 3D · звёзды и галактики","/astronomy"],
 ["Формулы","Математика и физика","/formulas"],["Единицы измерения","Перевод величин","/units"],
 ["Учебные материалы","Работа с документами","/materials"],["Карточки","Повторение тем","/review-cards"],
 ["Пробный экзамен","Вопросы по предметам","/exam"],["План подготовки","Цели и сроки","/exam-plan"],
 ["Устный экзамен","Практика ответов","/oral-exam"],["Тест из PDF","Свои материалы","/pdf-quiz"],
 ["Тренажёр SQL","Базы данных","/sql-lab"],["Сборник НТЦ","Группы и предметы · 2026","https://www.ntc.tj/images/Downloads/13_fanhoi_imtihon.pdf"]
];
const rand=n=>1+Math.floor(Math.random()*n);
function math(i,limit){
 const a=rand(limit),b=rand(limit);
 return [[a+" + "+b,a+b],[a+b+" − "+b,a],[a+" × "+b,a*b],[a*b+" ÷ "+b,a]][i%4];
}
function questions(mode,group,limit){
 if(mode===1)return Array.from({length:10},(_,i)=>math(i,limit));
 if(mode===2)return groups[group].flatMap(id=>{
  const [title,q,a,r,b]=subjects[id];
  return [[title+" · "+q,a],[title+" · "+r,b]];
 });
 return Array.from({length:8},(_,i)=>{
  const x=rand(limit),a=rand(9);
  if(i%4===0)return [a+"x + 5 = "+(a*x+5)+". Найди x",x];
  if(i%4===1)return ["Найди "+a*10+"% от "+x*10,a*x];
  if(i%4===2)return ["Периметр прямоугольника со сторонами "+a+" и "+x,2*(a+x)];
  return math(i,limit);
 });
}
const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
function calendar(e){
 const title=e.title.replace(/[\\,;]/g,"\\$&").replace(/[\r\n]/g," ");
 const ics=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//DeepStep//Study//RU","BEGIN:VEVENT","UID:"+e.id+"@deepstep","DTSTAMP:"+stamp(Date.now()),"DTSTART:"+stamp(e.at),"DTEND:"+stamp(e.at+1800000),"SUMMARY:"+title,"BEGIN:VALARM","TRIGGER:-PT10M","ACTION:DISPLAY","DESCRIPTION:DeepStep","END:VALARM","END:VEVENT","END:VCALENDAR",""].join("\r\n");
 return "data:text/calendar;charset=utf-8,"+encodeURIComponent(ics);
}
const norm=s=>String(s).trim().replace(/\s+/g," ").toLowerCase();
export default function Academy(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Study key={user.username} storage={"deepstep.academy.v1."+user.username}/>:<Navigate to="/login" replace/>;
}
function Study({storage}){
 const [state,set]=useState(()=>{try{return JSON.parse(localStorage.getItem(storage))||{}}catch{return {}}});
 const {favorites=[],events=[],run,history=[]}=state;
 const [tab,go]=useState(run?.mode||0),[filter,search]=useState(""),[only,star]=useState(false);
 const [group,pick]=useState(0),[limit,level]=useState(10),[minutes,time]=useState(5);
 const [now,tick]=useState(Date.now),[error,warn]=useState("");
 function save(patch){
  const next={...state,...patch};
  set(next);
  try{localStorage.setItem(storage,JSON.stringify(next));warn("")}catch{warn("Память браузера недоступна. Сохранение действует только до обновления.")}
 }
 useEffect(()=>{
  const timer=setInterval(()=>tick(Date.now()),1000);
  return ()=>clearInterval(timer);
 },[]);
 const expired=run&&now>=run.end;
 function begin(mode=tab,g=group,l=limit,m=minutes){
  const start=Date.now();
  tick(start);
  save({run:{mode,g,l,m,end:start+m*60000,items:questions(mode,g,l),answers:[]}});
 }
 function finish(){
  const score=run.items.filter(([,a],i)=>norm(a)===norm(run.answers[i]||"")).length;
  save({run:null,history:[{...run,score,at:Date.now()},...history].slice(0,20)});
 }
 function schedule(e){
  e.preventDefault();
  const f=new FormData(e.currentTarget),at=Date.parse(f.get("date")),title=f.get("title").trim();
  if(!title||!(at>Date.now()))return warn("Укажи тему и будущее время.");
  save({events:[...events,{id:Date.now(),title,at}].sort((a,b)=>a.at-b.at)});
  e.currentTarget.reset();
 }
 const left=run?Math.max(0,Math.ceil((run.end-now)/1000)):0;
 const visible=resources.filter(row=>(!only||favorites.includes(row[2]))&&norm(row.slice(0,2).join(" ")).includes(norm(filter)));
 return <section className="career academy">
  <header className="career-card"><h1>Учёба и экзамены</h1><Link className="choice-pill" to="/universe#academy">Курсы по коду →</Link>
   <p>Прогресс и расписание сохраняются в этом браузере.</p>
   <div className="career-row">{tabs.map((title,i)=><button key={i} disabled={!!run} aria-pressed={tab===i} onClick={()=>go(i)}>{title}</button>)}</div>
  </header>
  {error&&<p role="alert">{error}</p>}
  {events.filter(e=>now>=e.at-600000&&now<e.at+1800000).map(e=><aside className="career-card" role="status" key={e.id}>{now<e.at?"Скоро":"Идёт занятие"} · {e.title} · {new Date(e.at).toLocaleTimeString()}</aside>)}
  {tab===0&&<>
   <label>Найти материал<input type="search" value={filter} onChange={e=>search(e.target.value)}/></label>
   <button aria-pressed={only} onClick={()=>star(!only)}>★ Избранное · {favorites.length}</button>
   {!visible.length&&<p>Материалы не найдены.</p>}
   <div className="academy-grid">{visible.map(([name,desc,url])=>{
    const on=favorites.includes(url);
    return <article key={url} className="career-card"><h3>{url.startsWith("/")?<Link to={url}>{name}</Link>:<a href={url}>{name} ↗</a>}</h3><p>{desc}</p>
    <button aria-pressed={on} onClick={()=>save({favorites:on?favorites.filter(x=>x!==url):[...favorites,url]})}>{on?"★ Убрать":"☆ В избранное"}</button></article>;
   })}</div>
  </>}
  {tab===4&&<>
   <form className="career-card" onSubmit={schedule}><h2>Новое занятие · 30 минут</h2>
    <label>Тема<input name="title" required maxLength={80}/></label>
    <label>Начало по местному времени<input name="date" required type="datetime-local"/></label>
    <button>Добавить занятие</button>
    <p>Напоминание за 10 минут на этой странице. Чтобы получить его вне сайта, импортируй файл в календарь и разреши уведомления.</p>
   </form>
   {events.map(e=><article key={e.id} className="career-card"><h3>{e.title}</h3><p>{new Date(e.at).toLocaleString()}</p>
    <div className="career-row"><a href={calendar(e)} download="DeepStep.ics">В календарь ↓</a><button onClick={()=>save({events:events.filter(x=>x.id!==e.id)})}>Удалить из расписания</button></div></article>)}
  </>}
  {tab>0&&tab<4&&!run&&<div className="career-card"><h2>{tabs[tab]}</h2>
   {tab===2?<><p>Часть А · 2026. Восемь авторских вопросов для разминки. Варианты языков ограничены русской литературой и английским. <a href={resources.at(-1)[2]}>Предметы по программе НТЦ ↗</a></p>
    <label>Группа<select value={group} onChange={e=>pick(+e.target.value)}>{names.map((n,i)=><option value={i} key={n}>{i+1}. {n}</option>)}</select></label>
    <p>{groups[group].map(i=>subjects[i][0]).join(" • ")}</p></>:<>
    <p>{tab===1?"10 примеров на четыре действия":"8 задач на уравнения, проценты, периметр и деление"}</p>
    <label>Сложность<select value={limit} onChange={e=>level(+e.target.value)}><option value={10}>Начальная</option><option value={30}>Средняя</option><option value={100}>Высокая</option></select></label></>}
   <label>Время<select value={minutes} onChange={e=>time(+e.target.value)}>{[1,3,5,10,20].map(m=><option key={m} value={m}>{m} мин</option>)}</select></label>
   <button onClick={()=>begin()}>Начать работу</button>
  </div>}
  {run&&<div className="career-card">
   <strong className="academy-clock">{expired?"Время вышло":Math.floor(left/60)+":"+String(left%60).padStart(2,"0")}</strong>
   {run.items.map(([q],i)=><label key={i}>{i+1}. {q}<input disabled={expired} autoComplete="off" maxLength={100} value={run.answers[i]||""} onChange={e=>{
    if(Date.now()>=run.end)return;
    const answers=[...run.answers];answers[i]=e.target.value;save({run:{...run,answers}});
   }}/></label>)}
   <button onClick={finish}>{expired?"Показать результат":"Завершить"}</button>
  </div>}
  {!run&&history.filter(r=>r.mode===tab).map((r,j)=><details className="career-card" key={r.at} open={j===0}>
   <summary>{r.score} из {r.items.length} · {new Date(r.at).toLocaleString()} · {tab===2?names[r.g]:r.m+" мин"}</summary>
   {r.items.map(([q,a],i)=><p key={i}>{q} · {r.answers[i]||"—"} {norm(a)===norm(r.answers[i]||"")?"✓":"→ "+a}</p>)}
   <button onClick={()=>begin(tab,r.g,r.l,r.m)}>Пересдать</button>
  </details>)}
 </section>;
}
