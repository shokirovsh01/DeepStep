import {useEffect,useMemo,useRef,useState} from "react";
import {compare} from "./versions";
import "./versions.css";

function stamp(row){
  return new Date(row.time).toLocaleString("ru")+" · "+row.active+" · "+row.label;
}

function Changes({before,after}){
  const names=[...new Set([...before,...after].map(f=>f.name))];
  const [name,select]=useState("");
  const changed=names.filter(n=>before.find(f=>f.name===n)?.code!==after.find(f=>f.name===n)?.code);
  const file=changed.includes(name)?name:changed[0];
  const old=before.find(f=>f.name===file),next=after.find(f=>f.name===file);
  const parts=useMemo(()=>compare(old?.code||"",next?.code||""),[old?.code,next?.code]);
  if(!file)return <p>Код совпадает во всех файлах.</p>;
  return <>
    <label>Изменённые файлы · {changed.length}
      <select value={file} onChange={e=>select(e.target.value)}>{changed.map(n=><option key={n}>{n}</option>)}</select>
    </label>
    <small>{!old?"Новый файл":!next?"Файл удалён":"− удалено · + добавлено"}</small>
    <pre className="version-diff">{parts.map((part,i)=>{
      const mark=part.added?"+ ":part.removed?"− ":"  ";
      return <span key={i} className={part.added?"v-add":part.removed?"v-del":""}>{mark+part.value.replace(/\n(?=.)/g,"\n"+mark).replace(/\n$/,"")}</span>;
    })}</pre>
  </>;
}

export default function Versions({history,files,active,lang,busy,replace,restore,limit,visible=true}){
  const [left,pick]=useState("");
  const [right,target]=useState("");
  const [note,say]=useState("");
  const [pending,lock]=useState(false);
  const button=useRef(null);
  const worker=useRef(null);
  const latest=useRef(null);
  const current=files.find(f=>f.name===active);
  const first=history.rows.find(r=>r.id===left)||history.rows[0];
  const second=history.rows.find(r=>r.id===right);

  useEffect(()=>{latest.current={files,active,busy,visible}});
  useEffect(()=>{
    function shortcut(e){
      if(visible&&e.shiftKey&&e.altKey&&e.code==="KeyF"){
        e.preventDefault();button.current?.click();
      }
    }
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[visible]);
  useEffect(()=>()=>{worker.current?.();latest.current=null},[]);

  async function commit(old,apply){
    const unchanged=()=>{
      const live=latest.current;
      return live?.visible&&!live.busy&&live.active===active&&live.files.length===files.length&&
        live.files.every((f,i)=>f.name===files[i].name&&f.code===files[i].code);
    };
    if(!unchanged())return say("Редактор изменился. Повтори действие.");
    if(!await history.record(files,active,old))return;
    if(!unchanged())return say("Редактор изменился. Повтори действие.");
    apply();
    pick("");target("");
  }
  function format(){
    lock(true);say("Форматирование…");
    try{
      const task=new Worker(new URL("./formatWorker.js",import.meta.url),{type:"module"});
      const timer=setTimeout(()=>{stop();lock(false);say("Форматтер не ответил. Код сохранён без изменений.")},30000);
      function stop(){clearTimeout(timer);task.terminate();worker.current=null}
      worker.current=stop;
      task.onerror=()=>{stop();lock(false);say("Не удалось загрузить форматтер.")};
      task.onmessage=async({data:{formatted,error}})=>{
        stop();
        try{
          if(error)return say("Код не изменён. "+error);
          if(limit&&formatted.length>limit)return say("После форматирования превышен лимит файла.");
          if(formatted===current.code)return say("Код уже отформатирован.");
          await commit("До форматирования",()=>{
            replace(formatted);say("Готово. Предыдущий код доступен в истории.");
          });
        }finally{lock(false)}
      };
      task.postMessage({code:current.code,lang});
    }catch{worker.current?.();lock(false);say("Форматтер недоступен.")}
  }
  return <section className="versions" aria-label="Версии кода">
    <div className="v-bar">
      <button type="button" ref={button} disabled={busy||pending||!current?.code.trim()} onClick={format} title="Shift + Alt + F">Форматировать</button>
      <button type="button" disabled={busy||pending} onClick={async()=>{
        if(await history.record(files,active,"Снимок")){pick("");say("Снимок сохранён")}
      }}>＋ Снимок</button>
      <small>Shift + Alt + F</small>
    </div>
    <small role="status">{history.error||note}</small>
    <details>
      <summary>История и сравнение · {history.rows.length}</summary>
      <p>До 25 версий в этом браузере. Сохраняется код и краткий вывод. Не вводи секреты.{lang==="sql"?" История запросов не восстанавливает базу данных.":""}</p>
      {first?<div className="v-body">
        <div className="v-select">
          <label>Версия для просмотра
            <select value={first.id} onChange={e=>pick(e.target.value)}>{history.rows.map((r,i)=><option key={r.id} value={r.id}>{i+1}. {stamp(r)}</option>)}</select>
          </label>
          <label>Сравнить с
            <select value={second?.id||""} onChange={e=>target(e.target.value)}>
              <option value="">Текущий код</option>
              {history.rows.map((r,i)=><option key={r.id} value={r.id}>{i+1}. {stamp(r)}</option>)}
            </select>
          </label>
        </div>
        {first.output&&<pre className="v-output">{first.output}</pre>}
        <Changes before={first.files} after={second?.files||files}/>
        <div className="v-bar">
          <button type="button" disabled={pending||busy} onClick={async()=>{
            if(!confirm("Восстановить все файлы выбранной версии? Текущий код останется в истории."))return;
            lock(true);
            try{await commit("До восстановления",()=>{restore(first);say("Версия восстановлена")})}finally{lock(false)}
          }}>Восстановить версию</button>
          <button type="button" disabled={pending||busy} onClick={async()=>{
            if(confirm("Очистить историю этого режима? Файлы останутся в редакторе.")&&await history.clear()){pick("");target("");say("История очищена")}
          }}>Очистить историю</button>
        </div>
      </div>:<p>Запусти код или сохрани первый снимок.</p>}
    </details>
  </section>;
}
