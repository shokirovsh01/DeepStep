import {api} from "../api/client";
import {useEffect,useState} from "react";
import {Link} from "react-router-dom";

const empty=()=>({title:"",text:"",quiz:""});
const field="w-full min-w-0 rounded-xl border border-slate-500 bg-transparent p-3";
export default function GroupCourses({group,quizzes,url,refresh}){
  const [open,setOpen]=useState(location.hash==="#courses");
  const [version,reload]=useState(0);
  const [courses,setCourses]=useState(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(!open)return;
    let active=true;
    apiCourses();
    async function apiCourses(){
      setFailed(false);
      try{
        const result=await api(url+"courses/");
        if(active)setCourses(result);
      }catch{if(active)setFailed(true)}
    }
    return ()=>{active=false};
  },[open,url,version]);
  return <section id="courses" className="stats-card space-y-3 rounded-2xl p-4">
    <button type="button" className="flex w-full items-center justify-between gap-3 text-left font-bold" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <span>✦ Курсы группы</span><span>{open?"Свернуть ↑":"Открыть ↓"}</span>
    </button>
    {open&&<>
      {group.owner&&<Builder storage={"course:"+group.owner_name+":"+group.id} quizzes={quizzes} url={url} published={()=>{
        reload(v=>v+1);refresh().catch(()=>setFailed(true));
      }}/>}
      {failed?<p role="alert">Не удалось обновить данные.</p>:!courses?<p>Загрузка…</p>:!courses.length?<p>Курсов пока нет.</p>:courses.map(course=>
        <article key={course.id} className="space-y-3 rounded-xl border border-slate-500 p-3">
          <h3 className="break-words text-xl font-bold">{course.title}</h3>
          {group.owner?<details><summary className="cursor-pointer">Прогресс учеников · {course.progress.length}</summary>
            {course.progress.map(row=><div className="my-2 break-words" key={row.name}>
              <strong>{row.name} · {row.completed.length}/{course.lessons.length}</strong>
              <p>Сданы уроки · {row.completed.map(i=>i+1).join(", ")||"—"}</p>
            </div>)}</details>:<div>Пройдено · {course.progress[0].completed.length}/{course.lessons.length}
              <progress className="w-full" max={course.lessons.length} value={course.progress[0].completed.length}/></div>}
          {!group.owner && (course.certificate || course.progress[0].completed.length===course.lessons.length) &&
            <Award key={course.certificate||"new"} course={course} url={url} refresh={()=>reload(v=>v+1)}/>}
          {course.lessons.map((lesson,i)=><details key={lesson.quiz} className="space-y-3 rounded-xl border border-slate-500 p-3">
            <summary className="cursor-pointer break-words font-semibold">{!group.owner&&course.progress[0].completed.includes(i)?"✓ ":""}{i+1}. {lesson.title}</summary>
            <p className="whitespace-pre-wrap break-words">{lesson.text}</p>
            <Link className="choice-pill" to={"/practice/"+lesson.quiz}>Открыть тест →</Link>
          </details>)}
        </article>)}
      <p className="text-sm">Урок засчитывается после сдачи теста. Учитываются и прошлые попытки.</p>
      <button type="button" className="choice-pill" onClick={()=>reload(v=>v+1)}>Обновить прогресс</button>
    </>}
  </section>;
}

function Builder({storage,quizzes,url,published}){
  const [draft,setDraft]=useState(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(storage));
      if(Array.isArray(saved?.lessons)&&saved.lessons.length)return saved;
    }catch{/* storage unavailable */}
    return {title:"",lessons:[empty()]};
  });
  const [busy,setBusy]=useState(false);
  const [warning,setWarning]=useState(false);
  const [notice,setNotice]=useState("");
  const {lessons}=draft;
  function save(next){
    setDraft(next);setNotice("");
    try{localStorage.setItem(storage,JSON.stringify(next));setWarning(false)}catch{setWarning(true)}
  }
  function edit(i,values){
    save({...draft,lessons:lessons.map((item,n)=>n===i?{...item,...values}:item)});
  }
  function move(i,j){
    const copy=[...lessons];
    [copy[i],copy[j]]=[copy[j],copy[i]];
    save({...draft,lessons:copy});
  }
  async function publish(event){
    event.preventDefault();
    if(busy)return;
    if(!draft.title.trim()||lessons.some(l=>!l.text.trim()||!l.title.trim()||!quizzes.some(q=>q.id===l.quiz))){
      setNotice("Заполни название, текст и тест каждого урока.");return;
    }
    setBusy(true);
    try{
      await api(url+"courses/",{method:"POST",body:draft});
      save({title:"",lessons:[empty()]});
      setNotice("Курс опубликован. Тесты добавлены в задания группы.");
      published();
    }catch(e){setNotice(e.data?.detail||"Публикация не удалась. Проверь название курса и выбранные тесты.")}
    finally{setBusy(false)}
  }
  return <details className="space-y-3"><summary className="cursor-pointer font-semibold">＋ Создать курс</summary>
    <p>Выбери отдельный тест для каждого урока из 30 последних. После публикации курс доступен всей группе без возможности редактирования.</p>
    <Link to="/shared-quizzes" className="choice-pill">Создать тест →</Link>
    <form onSubmit={publish}>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <label className="block">Название курса<input className={field} required maxLength={120} value={draft.title} onChange={e=>save({...draft,title:e.target.value})}/></label>
        {lessons.map((item,i)=><div key={i} className="space-y-2 rounded-xl border border-slate-500 p-3">
          <label className="block">Урок {i+1}<input className={field} required maxLength={120} value={item.title} onChange={e=>edit(i,{title:e.target.value})}/></label>
          <label className="block">Материал<textarea className={field} required rows={5} maxLength={6000} value={item.text} onChange={e=>edit(i,{text:e.target.value})}/></label>
          <label className="block">Проверочный тест<select className={field} required value={item.quiz} onChange={e=>edit(i,{quiz:e.target.value})}>
            <option value="">Выбери тест</option>
            {quizzes.map(q=><option key={q.id} value={q.id} disabled={lessons.some((l,n)=>n!==i&&l.quiz===q.id)}>{q.title}</option>)}
          </select></label>
          <div className="choice-pills">
            {i>0&&<button type="button" className="choice-pill" onClick={()=>move(i,i-1)}>↑ Выше</button>}
            {i+1<lessons.length&&<button type="button" className="choice-pill" onClick={()=>move(i,i+1)}>↓ Ниже</button>}
            {lessons.length>1&&<button type="button" className="choice-pill" onClick={()=>save({...draft,lessons:lessons.filter((_,n)=>n!==i)})}>Убрать урок</button>}
          </div>
        </div>)}
        <p className="text-sm">{warning?"Не удалось сохранить черновик.":"Черновик сохраняется в этом браузере."}</p>
        <div className="choice-pills">
          {lessons.length<15&&<button className="choice-pill" type="button" onClick={()=>save({...draft,lessons:[...lessons,empty()]})}>＋ Добавить урок</button>}
          <button className="gradient-btn rounded-xl p-3" disabled={!quizzes.length}>{busy?"Публикация…":"Опубликовать курс"}</button>
        </div>
      </fieldset>
    </form>
    {notice&&<p role="status">{notice}</p>}
  </details>;
}

function Award({course,url,refresh}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const code=course.certificate;
  async function change(){
    if(busy)return;
    if(code&&!window.confirm("Отключить публичную проверку? Старые ссылки и QR-коды перестанут работать."))return;
    setBusy(true);setError("");
    try{
      if(code)await api("/practice/certificates/"+code+"/",{method:"DELETE"});
      else await api(url+"courses/"+course.id+"/certificate/",{method:"POST"});
      refresh();
    }catch(e){setError(e.data?.detail||"Не удалось обновить сертификат. Попробуй ещё раз.")}
    finally{setBusy(false)}
  }
  return <div className="space-y-2 rounded-xl border border-amber-500 p-3">
    <strong>✦ Курс пройден</strong>
    <p>По ссылке и QR-коду любой сможет увидеть твой логин, название курса, число уроков и дату выдачи.</p>
    <div className="choice-pills">
      {code&&<Link className="choice-pill" to={"/certificate/"+code}>Открыть сертификат →</Link>}
      <button disabled={busy} type="button" className="choice-pill" onClick={change}>{code?"Отозвать ссылку":"Получить сертификат"}</button>
    </div>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
