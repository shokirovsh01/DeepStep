import {useEffect, useRef, useState} from "react";
import {Link, Navigate, useNavigate, useParams} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";

const panel = "glass-panel rounded-2xl p-4 sm:p-6 grid gap-3 min-w-0 [overflow-wrap:anywhere]";
const field = "w-full min-w-0 rounded-xl border border-slate-400/50 bg-transparent p-3";
const primary = "gradient-btn rounded-xl px-5 py-3 w-fit";

export default function Channels(){
  const {user,loading}=useAuth();
  const {id}=useParams();
  if(loading) return null;
  if(!user) return <Navigate to="/login" replace/>;
  if(id && !/^[1-9][0-9]{0,17}$/.test(id)) return <Navigate to="/channels" replace/>;
  return <Board key={user.username+":"+id} id={id}/>;
}

function Board({id}){
  const navigate=useNavigate();
  const [mode,filter]=useState("all");
  const [term,search]=useState("");
  const [offset,page]=useState(0);
  const [result,setResult]=useState(null);
  const [version,reload]=useState(0);
  const [error,alertUser]=useState("");
  const [busy,lock]=useState(false);
  const draft=useRef(null);
  const path=id?"/channels/"+id+"/":"/channels/";
  const query=path+"?"+new URLSearchParams({mode,q:term,offset});
  const data=result?.query===query?result:null;
  const channel=data?.channel;

  useEffect(()=>{
    const controller=new AbortController();
    api(query,{signal:controller.signal}).then(value=>{
      if(!controller.signal.aborted) setResult({...value,query});
    }).catch(()=>{
      if(!controller.signal.aborted) alertUser("Не удалось открыть каналы. Попробуй обновить страницу.");
    });
    return ()=>controller.abort();
  },[query,version]);

  async function act(body,form){
    if(busy) return;
    lock(true);
    alertUser("");
    try{
      const response=await api(path,{method:"POST",body});
      if(!id) return navigate("/channels/"+response.id);
      if(form){ form.reset(); draft.current=null; page(0); }
      if(body.action==="remove" && data.rows.length===1) page(Math.max(0,offset-20));
      reload(v=>v+1);
    }catch(e){
      alertUser(e.status===400?"Проверь текст. Название твоего канала должно быть уникальным.":"Не удалось сохранить изменения.");
    }finally{lock(false);}
  }

  function submit(e){
    e.preventDefault();
    const form=e.currentTarget;
    const values=Object.fromEntries(new FormData(form));
    if(!id) return act(values);
    if(draft.current?.body!==values.body) draft.current={...values,action:"publish",request_id:crypto.randomUUID()};
    act(draft.current,form);
  }

  return <section className="mx-auto grid w-full max-w-4xl min-w-0 gap-4 pb-10">
    <div className="flex flex-wrap justify-between gap-2">
      <Link className="choice-pill" to={id?"/channels":"/friends"}>← {id?"Каналы":"Друзья"}</Link>
      <button className="choice-pill" onClick={()=>{alertUser("");reload(v=>v+1);}}>Обновить</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!id && <>
      <header className={panel+" bg-gradient-to-br from-indigo-500/20 to-cyan-400/5"}>
        <h1 className="text-3xl font-bold">✦ Каналы</h1>
        <p>Делись конспектами и находи авторов, у которых интересно учиться.</p>
        <details><summary className="cursor-pointer font-bold">＋ Создать канал</summary>
          <form onSubmit={submit} className="mt-4 grid gap-3">
            <input name="title" className={field} placeholder="Название канала" aria-label="Название канала" maxLength={80} required/>
            <textarea name="description" className={field} placeholder="О чём канал" aria-label="Описание" maxLength={400}/>
            <small>Публикации видны всем пользователям DeepStep. Автором будет указан твой профиль.</small>
            <button disabled={busy} className={primary}>Создать</button>
          </form>
        </details>
      </header>
      <form className="flex gap-2" onSubmit={e=>{e.preventDefault();page(0);search(e.currentTarget.elements.term.value.trim());}}>
        <input className={field} name="term" type="search" aria-label="Поиск каналов" placeholder="Название или автор" maxLength={80}/>
        <button className="choice-pill">Найти</button>
      </form>
      <div className="flex flex-wrap gap-2">{Object.entries({all:"Все",subscriptions:"Подписки",mine:"Мои каналы"}).map(([key,label])=>
        <button className="choice-pill aria-pressed:ring-2" key={key} aria-pressed={mode===key} onClick={()=>{page(0);filter(key);}}>{label}</button>)}</div>
    </>}
    {channel && <header className={panel+" bg-gradient-to-br from-indigo-500/20 to-cyan-400/5"}>
      <h1 className="text-3xl font-bold">{channel.title}</h1>
      <span>@{channel.author} · Подписчиков {channel.followers}</span>
      <p>{channel.description}</p>
      {channel.mine?<form className="grid gap-3" onSubmit={submit}>
        <textarea className={field} name="body" aria-label="Новая публикация" placeholder="Новая публикация…" required disabled={busy} maxLength={4000}/>
        <button disabled={busy} className={primary}>Опубликовать</button>
      </form>:<button disabled={busy} className={primary} onClick={()=>act({action:channel.subscribed?"unsubscribe":"subscribe"})}>{channel.subscribed?"Отписаться":"Подписаться"}</button>}
    </header>}
    {!data && !error && <p>Загрузка…</p>}
    {data && !data.rows.length && <p>{id?"Здесь пока нет публикаций.":"Каналов не найдено."}</p>}
    <div className={id?"grid gap-4":"grid gap-4 sm:grid-cols-2"}>
      {data?.rows.map(row=>id?<article className={panel} key={row.id}>
        <time className="text-sm opacity-75" dateTime={row.created_at}>{new Date(row.created_at).toLocaleString("ru")}</time>
        <p className="whitespace-pre-wrap">{row.body}</p>
        {channel.mine && <button disabled={busy} className="choice-pill w-fit" onClick={()=>{if(window.confirm("Удалить публикацию?")) act({action:"remove",post:row.id});}}>Удалить</button>}
      </article>:<Link className={panel+" hover:ring-1 hover:ring-indigo-400"} key={row.id} to={"/channels/"+row.id}>
        <small>@{row.author} · {row.mine?"Твой канал":row.subscribed?"В подписках":"Подписчиков "+row.followers}</small>
        <strong className="text-xl">{row.title} →</strong>
        <p className="line-clamp-3">{row.description}</p>
      </Link>)}
    </div>
    <div className="flex gap-2">
      {offset>0 && <button className="choice-pill" onClick={()=>page(offset-20)}>Назад</button>}
      {data?.more && <button className="choice-pill" onClick={()=>page(offset+20)}>Далее</button>}
    </div>
  </section>;
}
