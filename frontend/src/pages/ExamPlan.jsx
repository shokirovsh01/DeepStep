import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import PageIntro from "../components/PageIntro";
import {useAuth} from "../context/useAuth";
import topics from "./lessonBank";
import {map,read} from "./skillData";
import Lumi from "./Lumi";

function localDay(){
  const d=new Date();
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
}
const iso=day=>new Date(day*86400000).toISOString().slice(0,10);

export default function ExamPlan(){
  const {user,loading}=useAuth();
  if(loading)return <p>Загрузка…</p>;
  const who=user?.username||"guest";
  return <Planner key={who} who={who}/>;
}

function Planner({who}){
  const key="deepstep-exam-plan:"+who;
  const [today,setToday]=useState(localDay);
  const [plan,setPlan]=useState(()=>read(key,{}));
  const [warning,setWarning]=useState(false);
  const [subject,select]=useState(()=>Object.hasOwn(map,plan.subject)?plan.subject:"algebra");
  const [,refresh]=useState(0);
  useEffect(()=>{
    function update(){setToday(localDay());refresh(n=>n+1)}
    const timer=setInterval(()=>setToday(localDay()),30000);
    window.addEventListener("focus",update);
    window.addEventListener("storage",update);
    return ()=>{clearInterval(timer);window.removeEventListener("focus",update);window.removeEventListener("storage",update)};
  },[]);
  const exam=plan[subject]||{};
  const date=exam.date??iso(today+14);
  const days=Date.parse(date)/86400000-today;
  function save(next,id=subject){
    const data={...plan,subject:id,[id]:next};
    setPlan(data);
    try{localStorage.setItem(key,JSON.stringify(data));setWarning(false)}catch{setWarning(true)}
  }
  const completed=read("deepstep-lessons:"+who,[]);
  const skills=map[subject].map(([id,drill,requires])=>{
    const stats=drill?read("deepstep-adaptive:"+who+":"+drill,{}):{};
    const ratio=stats.total?stats.correct/stats.total:null;
    const mastered=stats.total>=4?ratio>=.75:Array.isArray(completed)&&completed.includes(id);
    return {id,drill,requires,stats,ratio,mastered,title:topics[subject].lessons.find(t=>t.id===id).title};
  });
  const mastered=skills.filter(s=>s.mastered);
  const pending=[...skills],order=[];
  while(pending.length){
    const eligible=pending.filter(s=>s.requires.every(id=>!pending.some(p=>p.id===id&&!p.mastered)));
    const chosen=eligible.sort((a,b)=>Number(a.mastered)-Number(b.mastered)||(a.ratio??1)-(b.ratio??1))[0]||pending[0];
    order.push(chosen);
    pending.splice(pending.indexOf(chosen),1);
  }
  const marks=exam.marks||{};
  const recent=new Map();
  for(const day of Object.keys(marks).sort()){
    if(day<iso(today)&&marks[day])recent.set(marks[day],day);
  }
  const schedule=Array.from({length:Math.min(7,Math.max(0,days)||0)},(_,i)=>{
    const day=iso(today+i);
    const done=skills.find(s=>s.id===marks[day]);
    const skill=done||[...order].sort((a,b)=>(recent.get(a.id)||"").localeCompare(recent.get(b.id)||""))[0];
    recent.set(skill.id,day);
    return {day,skill,done:!!done};
  });
  const focus=schedule.find(s=>!s.done)?.skill;
  const advice=!exam.date?"Выбери дату экзамена. Я расставлю темы по порядку и учту результаты тренировок.":
    days<=0?days===0?"Сегодня экзамен. Вспомни основные формулы и оставь время на отдых.":"Экзамен позади. Выбери новую дату для следующего плана.":
    !focus?"Все занятия на экране отмечены. Пора отдохнуть!":
    (schedule[0].done?"На сегодня всё! Следующая тема":"Начнём с темы")+" «"+focus.title+"». "+
    (focus.stats.total?"Правильных ответов "+focus.stats.correct+" из "+focus.stats.total+". ":"")+
    (focus.mastered?"Попробуй решить пример без подсказок.":"Разбери пример из урока и объясни решение своими словами.");
  return <section className="mx-auto max-w-3xl space-y-4">
    <PageIntro title="Подготовка к экзамену" description="План на ближайшие семь дней. Даты и отметки сохраняются в этом браузере."/>
    <div className="choice-pills">{Object.keys(map).map(id=><button type="button" className="choice-pill" key={id} aria-pressed={subject===id}
      onClick={()=>{select(id);save(plan[id]||{},id)}}>{topics[id].name}</button>)}</div>
    <form key={subject} className="stats-card flex flex-wrap items-end gap-3 rounded-2xl p-4" onSubmit={e=>{
      e.preventDefault();
      const value=e.currentTarget.elements.examDate.value;
      save({...exam,date:value});
    }}>
      <label className="grid min-w-0 gap-2">Дата экзамена<input className="min-w-0 rounded-lg border p-2" name="examDate" type="date" min={iso(today)} required defaultValue={date}/></label>
      <button className="gradient-btn rounded-xl px-4 py-3">{exam.date?"Обновить дату":"Составить план"}</button>
    </form>
    {warning&&<p role="alert">Браузер не сохранил план. Отметки доступны до ухода со страницы.</p>}
    <Lumi message={advice} mood={schedule[0]?.done?"win":focus?"think":"idle"} task={focus?.title} context={advice}/>
    {exam.date&&days>0&&<>
      <div className="stats-card space-y-2 rounded-2xl p-4">
        <h2 className="text-xl font-bold">До экзамена · {days} дн.</h2>
        <p>Освоено тем · {mastered.length} из {skills.length}</p>
        <progress style={{width:"100%",accentColor:"#9773ef"}} value={mastered.length} max={skills.length}/>
        <p className="text-sm">Галочка отмечает занятие. Освоение темы зависит от уроков и тренировок.</p>
      </div>
      <ol className="grid gap-3">{schedule.map(({day,skill,done},i)=>
        <li key={day} className="stats-card space-y-2 rounded-2xl p-4" style={{borderLeft:"4px solid "+(done?"#45c8ac":i?"#8b87be":"#eeaf56")}}>
          <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={done} onChange={()=>save({...exam,marks:{...marks,[day]:done?null:skill.id}})}/>
            {i===0?"Сегодня · ":""}{day.slice(5).split("-").reverse().join(".")} · {done?"Занятие выполнено":skill.mastered?"Повторение":"Изучение"}</label>
          <h3 className="text-lg font-bold">{skill.title}</h3>
          <div className="choice-pills">
            <Link className="choice-pill" to={"/learning-paths?subject="+subject+"&lesson="+skill.id}>Открыть урок →</Link>
            {skill.drill&&<Link className="choice-pill" to={"/adaptive-practice?skill="+skill.drill}>Практика →</Link>}
          </div>
        </li>)}</ol>
    </>}
    <div className="choice-pills"><Link className="choice-pill" to={"/oral-exam?subject="+subject}>Устный экзамен →</Link><Link className="choice-pill" to="/exam">Пробный экзамен →</Link><Link className="choice-pill" to="/skill-map">Карта навыков →</Link></div>
  </section>;
}
