import Versions from "./Versions.jsx";
import {useVersions} from "./useVersions";
import CodeInput from "./CodeInput";
import {useEffect,useRef,useState} from "react";
import {useAuth} from "../context/useAuth";
import {Link} from "react-router-dom";
import "./sqlLab.css";

const sample=`CREATE TABLE IF NOT EXISTS planets (
  id INTEGER PRIMARY KEY, name TEXT, moons INTEGER
);
INSERT OR IGNORE INTO planets VALUES
  (1, 'Земля', 1), (2, 'Марс', 2), (3, 'Венера', 0);

SELECT name, moons FROM planets ORDER BY moons DESC;`;

export default function SqlSandbox({visible=true}){
  const [code,setCode]=useState(sample);
  const [cursor,move]=useState(null);
  const nextStep=useRef(null);
  function edit(value){
    move(null);
    nextStep.current=null;
    setCode(value);
  }
  const [output,show]=useState(null);
  const [busy,setBusy]=useState(false);
  const {user}=useAuth();
  const prefix="ds-sql:"+encodeURIComponent(user?.username||":guest")+":";
  const [name,rename]=useState("Проект 1");
  const [notice,say]=useState("");
  const [names,list]=useState(()=>{try{return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length))}catch{return []}});
  const pending=useRef(null);
  const history=useVersions(prefix+"queries");
  const finishRun=useRef(null);
  function restore(key){
    if(!key||!confirm("Заменить текущую базу и код сохранённым проектом?"))return;
    try{
      const item=JSON.parse(localStorage.getItem(prefix+key));
      const bytes=Uint8Array.from(atob(item.data),x=>x.charCodeAt(0));
      rename(key);edit(item.code);run({action:"restore",bytes});
    }catch{say("Не удалось открыть проект.")}
  }
  const worker=useRef(null);
  const timer=useRef(null);
  useEffect(()=>()=>{worker.current?.terminate();clearTimeout(timer.current)},[]);
  function reset(error){
    move(null);nextStep.current=null;
    finishRun.current?.({error:error||"Остановлено"});finishRun.current=null;
    clearTimeout(timer.current);
    worker.current?.terminate();
    worker.current=null;
    setBusy(false);
    show(error?{error}:null);
  }
  function run(command){
    if(busy)return;
    if(command?.action==="step"){
      nextStep.current=command;
      finishRun.current=data=>{
        if(!data.finished)history.record([{name:"query.sql",code}],"query.sql",
          "Шаг "+command.number+(data.error?" · Ошибка":""),data.error||data.step?.sql);
      };
    }else if(!command?.action){
      move(null);
      finishRun.current=data=>history.record([{name:"query.sql",code}],"query.sql",
        data.error?"Ошибка":"Выполнено",data.error||"Наборов результатов: "+(data.results?.length||0));
    }
    if(command?.action==="save"){
      if(!name.trim())return say("Введи название");
      if(names.includes(name.trim())&&!confirm("Перезаписать проект?"))return;
      pending.current={name:name.trim(),code};
    }
    say("");
    try{
      if(!worker.current){
      const db=new Worker(new URL("./freeSqlWorker.js",import.meta.url),{type:"module"});

      db.onmessage=({data})=>{
        if(worker.current!==db)return;
        finishRun.current?.(data);finishRun.current=null;
        clearTimeout(timer.current);
        setBusy(false);
        const request=nextStep.current;
        nextStep.current=null;
        if(data.finished){
          if(request)move({done:true});
          say("Больше нет команд.");
          return;
        }
        if(request&&data.step){
          const remaining=data.step.remaining.trimStart();
          move({number:request.number,remaining,done:!remaining});
        }
        if(data.action==="download"){
          const a=document.createElement("a");
          a.href=URL.createObjectURL(new Blob([data.bytes],{type:"application/vnd.sqlite3"}));
          a.download="DeepStep.sqlite";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        }else if(data.action==="save"){
          const item=pending.current;
          try{
            if(data.bytes.length>3000000)throw Error();
            let raw="";
            for(let i=0;i<data.bytes.length;i+=8192)raw+=String.fromCharCode(...data.bytes.subarray(i,i+8192));
            localStorage.setItem(prefix+item.name,JSON.stringify({code:item.code,data:btoa(raw)}));
            list(prev=>[...new Set([...prev,item.name])]);say("Проект сохранён в этом браузере");
          }catch{say("Не хватает места. Скачай базу файлом.")}
        }else show(data);
      };
      db.onerror=()=>{if(worker.current===db)reset("Не удалось запустить SQLite. База сброшена.")};
      worker.current=db;
      }
      setBusy(true);
      if(!command?.action||command.action==="restore")show(null);
      timer.current=setTimeout(()=>reset("Превышено время выполнения. Временная база сброшена."),15000);
      worker.current.postMessage(command?.action?command:code);
    }catch{reset("Браузер не смог запустить SQLite.")}
  }
  return <div className="sql-console">
    <h2>SQL · Свободная практика</h2>
    <p>SQLite в браузере. Таблицы сохраняются между запусками до выхода со страницы или сброса. Лимит выполнения — 15 секунд.</p>
    <div className="sql-track">
      <input aria-label="Название проекта" className="rounded-xl bg-slate-900 p-2 max-w-full" value={name} maxLength={60} onChange={e=>rename(e.target.value)}/>
      <button disabled={busy} onClick={()=>run({action:"save"})}>Сохранить проект</button>
      <select className="rounded-xl bg-slate-900 p-2 max-w-full" aria-label="Открыть проект" value="" disabled={busy} onChange={e=>restore(e.target.value)}><option value="">Открыть проект</option>{names.map(n=><option key={n}>{n}</option>)}</select>
      <button disabled={busy} onClick={()=>run({action:"download"})}>Скачать .sqlite</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
    {!!output?.schema?.length&&<details><summary>Схема таблиц и связи</summary><div className="sql-tables">{output.schema.map(t=><article key={t.name} className="rounded-xl bg-slate-900 p-3"><strong>{t.name}</strong>{t.columns.map(c=><p key={c}>{c}</p>)}{t.links.map((l,i)=><p className="text-teal-300" key={i}>{l}</p>)}</article>)}</div></details>}
    <Versions history={history} files={[{name:"query.sql",code}]} active="query.sql" lang="sql" busy={busy} visible={visible}
      replace={value=>{edit(value);show(null)}} restore={row=>{edit(row.files[0].code);show(null)}}/>
    <CodeInput lang="sql" extra={output?.tables||[]} aria-label="SQL" spellCheck={false} rows={10} value={code} onChange={e=>edit(e.target.value)}
      onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();run()}}}/>
    <div className="sql-track">
      <button className="sql-go" onClick={run} disabled={busy||!code.trim()}>{busy?"Выполнение…":"Выполнить"}</button>
      <button className="sql-step" disabled={busy||!code.trim()||!!cursor?.done}
        onClick={()=>run({action:"step",number:(cursor?.number||0)+1,sql:cursor?.remaining||code})}>
        {cursor?"Следующий шаг":"По шагам"}
      </button>
      {cursor&&<button disabled={busy} onClick={()=>{move(null);show(null);say("")}}>К началу скрипта</button>}
      <button onClick={()=>edit(sample)} disabled={busy}>Пример</button>
      <button onClick={()=>edit("")} disabled={busy}>Очистить код</button>
      <button onClick={()=>{if(window.confirm("Удалить все временные таблицы? Код останется."))reset()}}>{busy?"Остановить и сбросить":"Сбросить базу"}</button>
      <Link className="self-center underline" to="/sql-lab">Тренажёр SQL →</Link>
    </div>
    <p>«По шагам» выполняет по одной команде. Правка кода и возврат к началу сохраняют изменения в базе. «Выполнить» запускает весь скрипт заново.</p>
    {cursor&&<div className="sql-progress" role="status">
      {cursor.number&&<strong>Шаг {cursor.number} выполнен</strong>}
      {output?.step&&<pre className="whitespace-pre-wrap break-all">{output.step.sql}</pre>}
      {cursor.done?"Скрипт завершён":<span>Дальше · {cursor.remaining.slice(0,80)}{cursor.remaining.length>80?"…":""}</span>}
    </div>}
    {output?.error?<p role="alert">{output.error}</p>:output&&<>
      <p role="status">Выполнено · Таблицы и представления: {output.tables.join(", ")||"нет"}</p>
      {output.results.map(({columns,values},i)=><div className="sql-grid" key={i}>
        <table><thead><tr>{columns.map((c,j)=><th key={j}>{c}</th>)}</tr></thead>
        <tbody>{values.map((row,k)=><tr key={k}>{row.map((v,j)=><td key={j}>{v??"NULL"}</td>)}</tr>)}</tbody></table>
        {!values.length&&<p>Нет строк</p>}
      </div>)}
      {output.truncated&&<p>Вывод сокращён. Уточни запрос или используй LIMIT.</p>}
    </>}
  </div>;
}
