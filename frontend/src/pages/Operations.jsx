import {useEffect, useState} from "react";
import {api} from "../api/client";

const labels = {
  quiz:"Прохождения тестов", training:"Завершённые тренировки", reviews:"Учебные работы",
  written:"Проверки ответов", practice:"Завершённые задания", live:"Викторины по владельцам групп",
};

export function Activity({rows}) {
  if (!rows?.length) return null;
  const max = Math.max(1, ...rows.map(row=>row.people));
  return <section className="stats-card rounded-2xl p-5 space-y-4" data-activity="">
    <h2 className="font-bold text-xl">Популярность за выбранный период</h2>
    <p className="text-sm">Полосы показывают число пользователей в каждом разделе. Один человек может быть в нескольких разделах.</p>
    <ul className="grid gap-5 sm:grid-cols-2">
      {rows.map(row=><li key={row.key} className="min-w-0 space-y-2">
        <strong>{labels[row.key]}</strong>
        <progress value={row.people} max={max} aria-label={labels[row.key]} className="stats-progress block h-2 w-full"/>
        <p className="text-sm">Пользователей · {row.people}　 Действий · {row.events}</p>
      </li>)}
    </ul>
  </section>;
}

export default function Operations(){
  const [rows,setRows]=useState([]);
  const [minutes,setMinutes]=useState(15);
  const [busy,setBusy]=useState(false);
  const [issue,setIssue]=useState("");
  const [version,refresh]=useState(0);
  useEffect(()=>{
    if(busy)return;
    const c=new AbortController();
    api("/operations/",{signal:c.signal}).then(data=>{
      if(!c.signal.aborted){setRows(data.services);setIssue("")}
    }).catch(()=>{if(!c.signal.aborted)setIssue("Не удалось обновить статусы. Повтори запрос.")});
    const timer=setTimeout(()=>refresh(v=>v+1),30000);
    return ()=>{c.abort();clearTimeout(timer)};
  },[version,busy]);

  async function change(row, toggle=false){
    const duration=row.until?0:minutes;
    const prompt=toggle?(row.enabled?"отключить до ручного включения?":"включить с сохранением паузы, если она активна?"):(duration?"приостановить на "+duration+" мин?":"снять паузу?");
    if(!window.confirm(row.label+" — "+prompt))return;
    const update=toggle?{enabled:!row.enabled}:{minutes:duration};
    setBusy(true);
    try{
      const data=await api("/operations/",{method:"POST",body:{service:row.key,...update}});
      setRows(data.services);
    }catch{window.alert("Изменение не подтверждено. Проверь актуальный статус.")}
    finally{setBusy(false)}
  }
  return <details className="stats-card rounded-2xl p-5" data-operations="">
    <summary className="font-bold cursor-pointer">Технические работы · управление доступом</summary>
    <p className="my-3">Пауза действует для всех до указанного времени. Начатые викторины и история чатов остаются доступны.</p>
    <div className="flex flex-wrap items-center gap-3">
      <label>Пауза на <select className="choice-pill" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>
        <option value="15">15 минут</option><option value="60">1 час</option><option value="240">4 часа</option>
      </select></label>
      <button className="choice-pill" disabled={busy} onClick={()=>refresh(v=>v+1)}>Обновить статусы</button>
    </div>
    {issue && <p role="alert">{issue}</p>}
    <ul aria-live="polite" className="mt-4 grid gap-3 md:grid-cols-3">
      {rows.map(row=><li key={row.key} className="rounded-xl border border-slate-400/40 p-4 grid gap-3">
        <strong>{row.label}</strong>
        <button type="button" role="switch" aria-checked={row.enabled} aria-label={row.label}
          className="choice-pill" disabled={busy||!!issue} onClick={()=>change(row,true)}>
          {row.enabled?"● Включено · Отключить":"○ Отключено · Включить"}
        </button>
        <p>{row.until?"Пауза до "+new Date(row.until).toLocaleString("ru"):"Без таймера"}</p>
        <button type="button" disabled={busy||!!issue} onClick={()=>change(row)} className="choice-pill self-end">
          {row.until?"Снять паузу":"Приостановить"}
        </button>
      </li>)}
    </ul>
  </details>;
}
