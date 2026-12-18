import {useEffect,useState,useRef} from "react";
import {Link} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import "./hosting.css";

const url="/sites/";
const link=id=>new URL("/p/"+id,new URL(window.deepStepApiBase||"/",location.origin)).href;
export default function Hosting({files,restore}){
 const {user}=useAuth();
 const [open,toggle]=useState(false),[title,name]=useState(""),[rows,list]=useState([]);
 const [busy,lock]=useState(false),[msg,say]=useState(""),[selected,select]=useState("");
 const generation=useRef(0);
 const current=rows.find(r=>r.id===selected);
 const size=files.reduce((n,f)=>n+new Blob([f.code]).size,0);
 useEffect(()=>{
   if(!open||!user)return;
   const c=new AbortController(),ticket=generation.current;
   api(url,{signal:c.signal}).then(data=>{if(!c.signal.aborted&&ticket===generation.current)list(data.rows)})
    .catch(()=>{if(!c.signal.aborted&&ticket===generation.current)say("Не удалось загрузить список. Открой панель заново.")});
   return ()=>c.abort();
 },[open,user]);
 async function act(action,row){
  const question={
    create:"Опубликовать все файлы редактора? Любой, у кого есть ссылка, сможет видеть исходный код.",
    update:"Заменить файлы проекта «"+row?.title+"» текущими файлами редактора?",
    publish:"Снова открыть доступ по старой ссылке?",
    delete:"Удалить проект и его предыдущую версию навсегда?",
    rollback:"Поменять текущую и предыдущую версии местами?",
    hide:"Закрыть публичную ссылку?",
    load:"Заменить локальные файлы редактора сохранённой копией?"
  };
  if(busy||!confirm(question[action]))return;
  lock(true);say("");
  try{
    if(action==="load"){
      const saved=await api(url+"?id="+row.id);
      if(saved.revision!==row.revision)throw Error("Версия изменилась. Обнови список.");
      restore(saved.files);select(row.id);name(saved.title);say("Файлы загружены в редактор.");return;
    }
    const body={action,...(row?{id:row.id,revision:row.revision}:{})};
    if(action==="create"||action==="update")Object.assign(body,{title:title.trim(),files});
    const data=await api(url,{method:"POST",body});
    generation.current++;list(data.rows);
    if(action==="create")select(data.rows[0].id);
    if(action==="delete"&&selected===row.id){select("");name("")}
    if(action==="rollback"&&selected===row.id){select("");name("")}
    say(({create:"Опубликовано. Ссылка готова.",update:"Сохранено. Адрес не изменился.",publish:"Ссылка открыта.",hide:"Ссылка закрыта.",delete:"Проект удалён.",rollback:"Версии поменялись местами. Загрузи нужную версию в редактор."})[action]);
  }catch(e){say(e.data?.files?.[0]&&typeof e.data.files[0]==="string"?e.data.files[0]:e.message||"Не удалось сохранить.")}
  finally{lock(false)}
 }
 async function copy(id){
   try{await navigator.clipboard.writeText(link(id));say("Ссылка скопирована.")}
   catch{say(link(id))}
 }
 const disabled=busy||!title.trim()||size>200000||files.length>24;
 return <details className="host41" onToggle={e=>toggle(e.currentTarget.open)}>
   <summary>↗ Опубликовать сайт · мои проекты</summary>
   {!user?<Link to="/login">Войти для публикации</Link>:<>
    <p>Публичная копия доступна без входа. Проверь, что в коде нет ключей, паролей и личных данных. Внешние ресурсы отключены.</p>
    <label>Название сайта<input value={title} disabled={busy} maxLength={80} placeholder="Например, Моя галактика" onChange={e=>name(e.target.value)}/></label>
    <p>{files.length} / 24 файлов · {Math.ceil(size/1000)} / 200 КБ · {rows.length} / 12 проектов</p>
    <div className="host-actions">
      {current&&<button className="go" disabled={disabled} onClick={()=>act("update",current)}>Обновить «{current.title}»</button>}
      <button className={current?"":"go"} disabled={disabled||rows.length>=12} onClick={()=>act("create")}>Опубликовать как новый</button>
    </div>
    <p role="status">{msg}</p>
    {rows.map(row=><article key={row.id} data-selected={row.id===selected}>
      <strong>{row.title}</strong>
      <p>{row.published?"Доступ по ссылке":"Скрыт"} · v{row.revision} · {new Date(row.updated).toLocaleString()}</p>
      {row.published&&<a href={link(row.id)} target="_blank" rel="noopener noreferrer">{link(row.id)}</a>}
      <div className="host-actions">
       {row.published&&<button onClick={()=>copy(row.id)}>Скопировать ссылку</button>}
       <button disabled={busy} onClick={()=>act("load",row)}>Открыть в редакторе</button>
       {row.id!==selected&&<button disabled={busy} onClick={()=>{select(row.id);name(row.title);say("Выбран проект для обновления. Файлы редактора не изменены.")}}>Выбрать для обновления</button>}
       <button disabled={busy} onClick={()=>act(row.published?"hide":"publish",row)}>{row.published?"Снять с публикации":"Вернуть на сайт"}</button>
       {row.rollback&&<button disabled={busy} onClick={()=>act("rollback",row)}>Откатить версию</button>}
       <button disabled={busy} onClick={()=>act("delete",row)}>Удалить</button>
      </div>
    </article>)}
   </>}
 </details>;
}