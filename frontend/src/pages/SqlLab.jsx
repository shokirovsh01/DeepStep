import {useState,useRef,useEffect} from "react";
import {useAuth} from "../context/useAuth";
import PageIntro from "../components/PageIntro";
import Lumi from "./Lumi";
import {tables,tasks} from "./sqlTasks";
import "./sqlLab.css";

function Grid({data}){
  return <div className="sql-grid"><table><thead><tr>{data.columns.map((c,i)=><th key={i}>{c}</th>)}</tr></thead>
    <tbody>{data.values.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell??"NULL"}</td>)}</tr>)}</tbody></table>
    {!data.values.length&&<p>Нет строк</p>}</div>;
}

export default function SqlLab(){
  const {user,loading}=useAuth();
  const id="deepstep-sql-v1:"+(user?.username||"guest");
  return loading?<p>Загрузка…</p>:<Lab key={id} storage={id}/>;
}
function Lab({storage}){
  const [done,setDone]=useState(()=>{
    try{return tasks.map((_,i)=>JSON.parse(localStorage.getItem(storage))?.[i]===true)}catch{return tasks.map(()=>false)}
  });
  const [index,setIndex]=useState(()=>Math.max(0,done.indexOf(false)));
  const [drafts,setDrafts]=useState({});
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState(null);
  const [hint,setHint]=useState(false);
  const [warning,setWarning]=useState(false);
  const job=useRef(null);
  useEffect(()=>()=>job.current?.(),[]);
  const sql=drafts[index]??(index===0?"SELECT * FROM pilots;":"");
  const [title,prompt,tip]=tasks[index];
  const count=done.filter(Boolean).length;
  function select(i){
    job.current?.();setBusy(false);setIndex(i);setResult(null);setHint(false);
  }
  function execute(){
    if(!sql.trim()||busy)return;
    setResult(null);setBusy(true);
    let worker,timer;
    function stop(){
      clearTimeout(timer);worker?.terminate();job.current=null;
    }
    job.current=stop;
    function finish(data){
      stop();setBusy(false);setResult(data);
      if(data.ok){
        const next=[...done];next[index]=true;setDone(next);
        try{localStorage.setItem(storage,JSON.stringify(next))}catch{setWarning(true)}
      }
    }
    try{
      worker=new Worker(new URL("./sqlWorker.js",import.meta.url),{type:"module"});
      timer=setTimeout(()=>finish({error:"Не удалось загрузить SQLite. Проверь соединение."}),30000);
      worker.onerror=()=>finish({error:"Не удалось запустить SQLite. Попробуй обновить страницу."});
      worker.onmessage=({data})=>{
        if(!data.ready)return finish(data);
        clearTimeout(timer);
        timer=setTimeout(()=>finish({error:"Запрос остановлен через 3 секунды. Упрости его."}),3000);
      };
      worker.postMessage({sql,index});
    }catch{finish({error:"Браузер не запустил тренажёр."})}
  }
  const message=result?.ok?(count===tasks.length?"Все задания пройдены! Можешь экспериментировать с запросами.":"Верно! Запрос прошёл проверку на двух наборах данных."):
    hint?tip:result?.extra?"На этих данных верно, но на других строках ответ меняется. Проверь условия запроса.":
    result?.error?"Проверь синтаксис и названия столбцов.":result?"Сравни результат с заданием. Проверь столбцы, число строк и порядок.":"Изучи таблицы и напиши запрос. Данные учебные, все вычисления выполняются в браузере.";
  return <section className="sql-lab space-y-4">
    <PageIntro title="Тренажёр SQL" description="Журнал космопорта · SQLite"/>
    <div className="sql-console">
      <strong>Миссии · {count} из {tasks.length}</strong>
      <div className="sql-track">{tasks.map(([name],i)=><button type="button" key={name} aria-pressed={index===i} onClick={()=>select(i)}>{done[i]?"✓":i+1} {name}</button>)}</div>
      <h2>{title}</h2><p>{prompt}</p>
      <div className="sql-tables">{tables.map(data=><details key={data.name} open={index===0&&data.name==="pilots"}>
        <summary>{data.name} · {data.values.length} строк</summary><Grid data={data}/></details>)}</div>
      <textarea aria-label="Запрос SQL" spellCheck={false} autoCapitalize="off" maxLength={4000} rows={4} placeholder="SELECT …" value={sql}
        disabled={busy} onChange={e=>{setDrafts({...drafts,[index]:e.target.value});setResult(null)}}
        onKeyDown={e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();execute()}}}/>
      <div className="sql-track"><button className="sql-go" disabled={busy||!sql.trim()} onClick={execute}>{busy?"Выполняю…":"▶ Выполнить и проверить"}</button>
        <button onClick={()=>setHint(!hint)}>{hint?"Скрыть подсказку":"Подсказка"}</button>
        {result?.ok&&count<tasks.length&&<button onClick={()=>select(done.findIndex((v,i)=>!v&&i>index)>=0?done.findIndex((v,i)=>!v&&i>index):done.indexOf(false))}>Следующее задание →</button>}
      </div>
      {result?.error?<p role="alert">{result.error}</p>:result&&<Grid data={result}/>}
    </div>
    <Lumi message={message} mood={result?.ok?"win":result||hint?"think":"idle"}/>
    <small>{warning?"Не удалось сохранить прогресс.":"Прогресс хранится в этом браузере."} · Ctrl + Enter запускает запрос</small>
  </section>;
}
