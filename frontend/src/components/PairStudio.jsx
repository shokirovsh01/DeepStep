import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {api} from "../api/client";
import {Workspace} from "./Collaboration";

export function PairStudio({username}){
  const initial=new URLSearchParams(location.search).get("pair")||"";
  const [open,toggle]=useState(!!initial),[room,choose]=useState(initial);
  const [friends,set]=useState(null),[message,say]=useState("");
  useEffect(()=>{
    if(!open)return;
    const c=new AbortController();
    api("/friends/",{signal:c.signal}).then(rows=>set(rows.filter(r=>r.status==="friends")))
      .catch(()=>{if(!c.signal.aborted)say("Не удалось загрузить друзей. Закрой и открой панель.")});
    return ()=>c.abort();
  },[open]);
  const friend=friends?.find(r=>String(r.room)===room);
  return <details open={open} onToggle={e=>toggle(e.currentTarget.open)}
    className="my-4 rounded-2xl border border-teal-400/40 bg-gradient-to-r from-teal-500/10 to-indigo-400/10 p-4 min-w-0">
    <summary className="cursor-pointer font-bold">⟨/⟩ Программировать вместе · Python и JavaScript</summary>
    <p className="my-3 text-sm">Выбери друга и отправь ему ссылку. Общие файлы сохраняются отдельно от личных. Запуск виден только тебе.</p>
    <div className="flex flex-wrap gap-3 items-center">
      <select className="choice-pill max-w-full" aria-label="Напарник" value={room} onChange={e=>{
        if(friend&&!confirm("Сменить напарника? Несохранённые правки пропадут."))return;
        choose(e.target.value);say("");
      }}>
        <option value="">Выбрать друга</option>
        {friends?.map(f=><option key={f.room} value={f.room}>{f.username}</option>)}
      </select>
      {friend&&<button className="choice-pill" onClick={async()=>{
        const url=location.origin+"/sandbox?pair="+room;
        try{await navigator.clipboard.writeText(url);say("Ссылка скопирована")}catch{say(url)}
      }}>Скопировать приглашение</button>}
      <Link to="/friends" className="underline">Мои друзья</Link>
    </div>
    <p className="break-all" role="status">{message||(friends&&room&&!friend?"Эта комната недоступна.":"")}</p>
    {friend&&<Workspace key={room} room={room} username={username} studio/>}
  </details>
}